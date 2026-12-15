/*
 * DOM extraction for LinkedIn job cards (current results-list layout).
 *
 * A card root is:
 *   <div role="button" componentkey="job-card-component-ref-<id>">
 * nested in single-child wrappers inside the results list.
 */
(function (root) {
  'use strict';

  const CARD_SELECTOR =
    'div[role="button"][componentkey^="job-card-component-ref-"]';

  const TITLE_SELECTOR = 'p span:not([aria-hidden="true"])';

  function clean(value) {
    return (value || '').replace(/\s+/g, ' ').trim();
  }

  function jobIdOf(card) {
    if (!card || !card.getAttribute) return null;

    const componentKey = card.getAttribute('componentkey') || '';
    const match = componentKey.match(/job-card-component-ref-(\d+)/);
    return match ? match[1] : null;
  }

  // The card root sits inside several single-child wrappers:
  //   item > bordered box > display:contents > [role=button card]
  // The whole item must be hidden, otherwise the border/background stays behind
  // as an empty card-shaped box. Climb through single-child wrappers that
  // contain exactly this one card and stop at the list container.
  function hideTargetOf(card) {
    let element = card;

    for (let depth = 0; depth < 5; depth += 1) {
      const parent = element.parentElement;
      if (!parent) break;
      if (parent.tagName === 'BODY' || parent.tagName === 'HTML') break;
      if (parent.tagName === 'UL' || parent.tagName === 'OL') break;
      if (parent.getAttribute('role') === 'list') break;
      if (parent.children.length !== 1) break;
      if (parent.querySelectorAll(CARD_SELECTOR).length !== 1) break;
      element = parent;
    }

    return element;
  }

  // While paused, the card stays visible and gets the dashed/dimmed marker.
  // That marker goes on the bordered box inside the item wrapper, because the
  // outer wrapper is display:contents and cannot draw an outline.
  function markTargetOf(card) {
    const item = hideTargetOf(card);
    if (item !== card && item.firstElementChild) {
      return item.firstElementChild;
    }
    return card;
  }

  // The divider that visually follows a hidden card must be hidden as well,
  // otherwise a stray horizontal line remains between the visible cards.
  function dividerAfter(target) {
    let element = target;

    for (let depth = 0; element && depth < 4; depth += 1) {
      const next = element.nextElementSibling;

      if (next) {
        if (next.matches('hr')) return next;

        const isCard =
          next.matches(CARD_SELECTOR) ||
          Boolean(next.querySelector(CARD_SELECTOR));
        if (!isCard) {
          const nested = next.querySelector('hr');
          if (nested) return nested;
        }
        return null;
      }

      const parent = element.parentElement;
      if (!parent) return null;
      if (parent.tagName === 'UL' || parent.tagName === 'OL') return null;
      if (parent.getAttribute('role') === 'list') return null;
      if (parent.querySelectorAll(CARD_SELECTOR).length > 1) return null;

      element = parent;
    }

    return null;
  }

  function linesOf(card) {
    return (card.innerText || card.textContent || '')
      .split('\n')
      .map(clean)
      .filter(Boolean);
  }

  function extractJob(card, customLabels) {
    const lines = linesOf(card);
    const titleElement = card.querySelector(TITLE_SELECTOR);

    return {
      id: jobIdOf(card),
      title: clean(titleElement && titleElement.textContent) || lines[0] || '',
      company: lines[1] || '',
      lines,
      workplaceType:
        root.LJF.detectWorkplaceType(lines, customLabels) ?? 'unknown',
    };
  }

  const api = {
    CARD_SELECTOR,
    jobIdOf,
    hideTargetOf,
    markTargetOf,
    dividerAfter,
    linesOf,
    extractJob,
  };

  root.LJF = Object.assign(root.LJF || {}, api);

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
