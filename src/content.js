/*
 * Applies the filter to every job card on the page and keeps applying it as
 * LinkedIn re-renders the results list (infinite scroll, SPA navigation).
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

  let rules = LJF.DEFAULTS;
  let lastStateKey = '';
  let lastBadgeKey = '';
  let timer = 0;
  let active = false;
  let observer = null;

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

  function reportBadge(hidden, paused) {
    const key = `${hidden}:${paused}`;
    if (key === lastBadgeKey) return;
    lastBadgeKey = key;

    browser.runtime
      .sendMessage({ type: 'ljf:badge', hidden, paused })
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
        const job = extractJob(card);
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
    document.documentElement.removeAttribute('data-ljf-hidden');
    document.documentElement.removeAttribute('data-ljf-marked');
    reportBadge(0, false);
  }

  async function start() {
    try {
      rules = await LJF.settings.load();
    } catch (error) {
      console.warn('[ljf] could not load settings, using defaults', error);
    }

    LJF.settings.onChange((next) => {
      rules = next;
      decisions.clear();
      lastStateKey = '';
      if (active) apply();
    });

    active = isJobsPage();
    if (active) {
      apply();
      startObserver();
    }

    // LinkedIn navigates without a page load. Decisions from the previous
    // results list are stale once the URL changes; path changes also toggle
    // filtering on and off when entering or leaving /jobs.
    let lastUrl = location.href;
    setInterval(() => {
      if (location.href === lastUrl) return;
      lastUrl = location.href;

      const nowActive = isJobsPage();
      if (nowActive === active) {
        if (active) {
          decisions.clear();
          lastStateKey = '';
          schedule();
        }
        return;
      }

      active = nowActive;
      if (active) {
        decisions.clear();
        lastStateKey = '';
        apply();
        startObserver();
      } else {
        stopObserver();
      }
    }, 500);
  }

  if (document.body) {
    start();
  } else {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  }
})();
