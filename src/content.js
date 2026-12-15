/*
 * Applies the filter to every job card on the page and keeps applying it as
 * LinkedIn re-renders the results list (infinite scroll, SPA navigation).
 * Also handles the per-tab on/off switch driven by the popup.
 */
(function () {
  'use strict';

  const {
    CARD_SELECTOR,
    jobIdOf,
    extractJob,
    hideTargetOf,
    markTargetOf,
    dividerAfter,
    shouldHide,
  } = LJF;

  // jobId -> { signature, hidden }. Virtualized lists discard and recreate DOM
  // nodes, so the decision must live outside the element. The signature is the
  // card's current textContent; if LinkedIn fills the card in asynchronously
  // (hydrated label, lazy content), the decision is recomputed instead of
  // staying stuck on an early "unknown" classification.
  const decisions = new Map();

  // Elements currently carrying our classes. Cleared and recomputed on every
  // apply so reused wrappers never keep a stale class.
  const managedTargets = new Set();
  const managedDividers = new Set();
  const managedRevealed = new Set();

  // LinkedIn renders a "… more" button inside truncated text blocks. The
  // data-testid is stable even though LinkedIn's class names are generated.
  const EXPAND_BUTTON_SELECTOR = '[data-testid="expandable-text-button"]';
  const clickedExpandButtons = new WeakSet();

  let rules = LJF.DEFAULTS;
  let lastStateKey = '';
  let lastBadgeKey = '';
  const TAB_DISABLED_KEY = 'ljf:tab-disabled';

  let timer = 0;
  let active = false;
  let observer = null;
  let tabDisabled = false;
  let lastHiddenCount = 0;
  let lastMarkedCount = 0;

  function readSessionValue(key) {
    try {
      return sessionStorage.getItem(key);
    } catch (error) {
      return null;
    }
  }

  function writeSessionValue(key, value) {
    try {
      sessionStorage.setItem(key, value);
    } catch (error) {
      // Storage can be unavailable in sandboxed or restricted contexts.
    }
  }

  // Returns the popup's explicit per-tab choice as a boolean, or null when
  // the tab has no manual choice yet and follows defaultEnabled.
  function readTabDisabledOverride() {
    const choice = readSessionValue(TAB_DISABLED_KEY);
    if (choice === 'disabled') return true;
    if (choice === 'enabled') return false;
    return null;
  }

  function writeTabDisabledOverride(disabled) {
    writeSessionValue(TAB_DISABLED_KEY, disabled ? 'disabled' : 'enabled');
  }

  // The content script matches all of linkedin.com so it is already present
  // when LinkedIn's SPA navigates into /jobs from another section.
  function isJobsPage() {
    const path = location.pathname;
    return path === '/jobs' || path.startsWith('/jobs/');
  }

  function clearManaged() {
    for (const element of managedTargets) {
      element.classList.remove('ljf-hidden');
      delete element.dataset.ljfHidden;
    }
    managedTargets.clear();

    for (const element of managedDividers) {
      element.classList.remove('ljf-hidden');
      delete element.dataset.ljfHidden;
    }
    managedDividers.clear();

    for (const element of managedRevealed) {
      element.classList.remove('ljf-revealed');
      delete element.dataset.ljfRevealed;
    }
    managedRevealed.clear();
  }

  function captureScrollPositions(element) {
    const positions = [];
    for (let node = element; node; node = node.parentElement) {
      if (typeof node.scrollTop !== 'number') continue;
      positions.push({
        node,
        top: node.scrollTop,
        left: node.scrollLeft || 0,
      });
    }
    return positions;
  }

  function restoreScrollPositions(positions) {
    for (const { node, top, left } of positions) {
      if (node.scrollTop !== top) node.scrollTop = top;
      if (node.scrollLeft !== left) node.scrollLeft = left;
    }
  }

  // Expanding a description can make the browser keep the clicked button in
  // view (scroll anchoring/focus), which scrolls the details pane to the
  // bottom. Restore the scroll positions right away and again after layout
  // settles.
  function clickWithoutScrolling(button) {
    const positions = captureScrollPositions(button);
    button.click();
    restoreScrollPositions(positions);

    const restore = () => restoreScrollPositions(positions);
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        restore();
        requestAnimationFrame(restore);
      });
    } else {
      setTimeout(restore, 0);
    }
  }

  // Clicking the "more" button expands the description in place. Buttons are
  // remembered so re-renders do not keep clicking (and possibly collapsing) a
  // button that was already handled.
  function expandDescriptions() {
    if (!rules.expandDescriptions) return;

    const buttons = document.querySelectorAll(EXPAND_BUTTON_SELECTOR);
    for (const button of buttons) {
      if (clickedExpandButtons.has(button)) continue;
      clickedExpandButtons.add(button);
      if (typeof button.click === 'function') clickWithoutScrolling(button);
    }
  }

  function reportBadge(hidden, paused) {
    const key = `${tabDisabled}:${hidden}:${paused}`;
    if (key === lastBadgeKey) return;
    lastBadgeKey = key;

    browser.runtime
      .sendMessage({
        type: 'ljf:badge',
        hidden,
        paused,
        disabled: tabDisabled,
      })
      .catch(() => {});
  }

  function apply() {
    timer = 0;
    if (!active) return;

    const cards = document.querySelectorAll(CARD_SELECTOR);
    const paused = Boolean(rules.paused);
    let hidden = 0;
    let marked = 0;

    clearManaged();

    for (const card of cards) {
      const id = jobIdOf(card);
      if (!id) continue;

      const signature = card.textContent || '';
      const cached = decisions.get(id);
      // Named separately from the outer `hidden` counter: this flag is per
      // card and must not shadow the count reported to the badge and logs.
      let isHidden;

      if (cached && cached.signature === signature) {
        isHidden = cached.hidden;
      } else {
        const job = extractJob(card, rules.customLabels);
        isHidden = shouldHide(job, rules);
        decisions.set(id, { signature, hidden: isHidden });

        if (rules.debug) {
          console.debug(
            '[ljf]',
            id,
            job.workplaceType,
            '|',
            job.title || '?',
            '|',
            job.company || '?'
          );
        }
      }

      if (!isHidden) continue;

      if (paused) {
        const marker = markTargetOf(card);
        marker.classList.add('ljf-revealed');
        marker.dataset.ljfRevealed = 'true';
        managedRevealed.add(marker);
        marked += 1;
        continue;
      }

      const target = hideTargetOf(card);
      target.classList.add('ljf-hidden');
      target.dataset.ljfHidden = 'true';
      managedTargets.add(target);

      const divider = dividerAfter(target);
      if (divider) {
        divider.classList.add('ljf-hidden');
        divider.dataset.ljfHidden = 'true';
        managedDividers.add(divider);
      }

      hidden += 1;
    }

    expandDescriptions();

    lastHiddenCount = hidden;
    lastMarkedCount = marked;

    const stateKey = paused
      ? `paused:${marked}:${cards.length}`
      : `hidden:${hidden}:${cards.length}`;

    if (stateKey !== lastStateKey) {
      lastStateKey = stateKey;
      document.documentElement.dataset.ljfHidden = String(hidden);
      document.documentElement.dataset.ljfMarked = String(marked);

      if (cards.length === 0) {
        console.debug('[ljf] no cards matched');
      } else if (paused) {
        console.debug(
          `[ljf] paused - marking ${marked} of ${cards.length} cards that would be hidden`
        );
      } else {
        console.debug(`[ljf] hiding ${hidden} of ${cards.length} cards`);
      }
    }

    reportBadge(hidden, paused);
  }

  function schedule() {
    if (!active || timer) return;
    timer = setTimeout(apply, 120);
  }

  function startObserver() {
    if (observer) return;
    observer = new MutationObserver(schedule);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  }

  function stopObserver() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    if (timer) {
      clearTimeout(timer);
      timer = 0;
    }

    clearManaged();
    decisions.clear();
    lastStateKey = '';
    lastHiddenCount = 0;
    lastMarkedCount = 0;
    document.documentElement.removeAttribute('data-ljf-hidden');
    document.documentElement.removeAttribute('data-ljf-marked');
    reportBadge(0, false);
  }

  function popupState() {
    return {
      ok: true,
      onJobsPage: isJobsPage(),
      disabled: tabDisabled,
      paused: Boolean(rules.paused),
      hidden: active ? lastHiddenCount : 0,
      marked: active ? lastMarkedCount : 0,
    };
  }

  function setTabDisabled(disabled) {
    const nextDisabled = Boolean(disabled);
    const changed = nextDisabled !== tabDisabled;

    // Any manual popup choice becomes an explicit per-tab override, so later
    // changes to the defaultEnabled setting no longer affect this tab.
    tabDisabled = nextDisabled;
    writeTabDisabledOverride(nextDisabled);

    if (changed) syncActive();
  }

  function onRuntimeMessage(message) {
    if (!message || typeof message.type !== 'string') return undefined;

    if (message.type === 'ljf:popup-get') {
      return ready.then(popupState);
    }

    if (message.type === 'ljf:set-tab-disabled') {
      return ready.then(() => {
        setTabDisabled(message.disabled);
        return popupState();
      });
    }

    return undefined;
  }

  function syncActive() {
    const nextActive = isJobsPage() && !tabDisabled;

    if (nextActive === active) {
      if (active) {
        // Still on a jobs page after an in-page navigation: the previous
        // results list is stale.
        decisions.clear();
        lastStateKey = '';
        schedule();
      } else {
        // Covers toggling the per-tab switch on a non-jobs LinkedIn page.
        reportBadge(0, false);
      }
      return;
    }

    active = nextActive;

    if (active) {
      decisions.clear();
      lastStateKey = '';
      apply();
      startObserver();
    } else {
      stopObserver();
    }
  }

  async function start() {
    try {
      rules = await LJF.settings.load();
    } catch (error) {
      console.warn('[ljf] could not load settings, using defaults', error);
    }

    const override = readTabDisabledOverride();
    tabDisabled = override ?? !rules.defaultEnabled;

    LJF.settings.onChange((next) => {
      rules = next;
      decisions.clear();
      lastStateKey = '';
      if (active) apply();
    });

    syncActive();

    // LinkedIn navigates without a page load. Decisions from the previous
    // results list are stale once the URL changes; path changes also toggle
    // filtering on and off when entering or leaving /jobs.
    let lastUrl = location.href;
    setInterval(() => {
      if (location.href === lastUrl) return;
      lastUrl = location.href;
      syncActive();
    }, 500);
  }

  // Resolves once start() has loaded settings, so popup messages that arrive
  // during startup wait for it.
  const ready = new Promise((resolve) => {
    const begin = () => {
      start()
        .catch((error) => {
          console.warn('[ljf] startup failed', error);
        })
        .finally(resolve);
    };

    if (document.body) begin();
    else document.addEventListener('DOMContentLoaded', begin, { once: true });
  });

  browser.runtime.onMessage.addListener(onRuntimeMessage);
})();
