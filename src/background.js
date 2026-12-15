/*
 * Background event page: per-tab badge rendering. Clicking the toolbar icon
 * opens src/popup.html; the content script owns the per-tab on/off state.
 */
(function () {
  'use strict';

  const NORMAL_TITLE = 'LinkedIn Jobs Filter';
  const OFF_TITLE = 'LinkedIn Jobs Filter (off for this tab)';
  const PAUSED_TITLE = 'LinkedIn Jobs Filter (paused)';
  const NORMAL_BADGE_COLOR = '#0A66C2';
  const OFF_BADGE_COLOR = '#6B7280';

  // Badge updates target a tab that may disappear mid-update; ignore rejections
  // so the event page does not log unhandled promise rejections.
  function ignoreFailure(result) {
    if (result && typeof result.catch === 'function') {
      result.catch(() => {});
    }
  }

  ignoreFailure(
    browser.action.setBadgeBackgroundColor({ color: NORMAL_BADGE_COLOR })
  );
  if (browser.action.setBadgeTextColor) {
    ignoreFailure(browser.action.setBadgeTextColor({ color: '#FFFFFF' }));
  }

  function badgeText(hidden) {
    if (!hidden || hidden <= 0) return '';
    return hidden > 999 ? '999+' : String(hidden);
  }

  function applyBadge(tabId, state) {
    const disabled = Boolean(state.disabled);
    const paused = Boolean(state.paused);
    let text = '';
    let title = NORMAL_TITLE;
    let color = NORMAL_BADGE_COLOR;

    if (disabled) {
      text = 'OFF';
      title = OFF_TITLE;
      color = OFF_BADGE_COLOR;
    } else if (paused) {
      title = PAUSED_TITLE;
    } else {
      text = badgeText(Number(state.hidden) || 0);
    }

    ignoreFailure(browser.action.setBadgeText({ tabId, text }));
    ignoreFailure(browser.action.setBadgeBackgroundColor({ tabId, color }));
    ignoreFailure(browser.action.setTitle({ tabId, title }));
  }

  browser.runtime.onMessage.addListener((message, sender) => {
    if (!message || message.type !== 'ljf:badge') return undefined;
    const tabId = sender.tab && sender.tab.id;
    if (tabId === undefined) return undefined;

    applyBadge(tabId, message);
    return undefined;
  });

  // Clear the count while a tab navigates; the content script reports a fresh
  // state once the LinkedIn page has rendered.
  browser.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo.status === 'loading') applyBadge(tabId, {});
  });
})();
