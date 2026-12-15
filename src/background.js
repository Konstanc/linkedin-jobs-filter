/*
 * Toolbar button + per-tab badge. There is no popup: clicking the icon opens
 * the options page embedded in the Add-ons Manager.
 */
(function () {
  'use strict';

  // Badge updates target a tab that may disappear mid-update; ignore rejections
  // so the event page does not log unhandled promise rejections.
  function ignoreFailure(result) {
    if (result && typeof result.catch === 'function') {
      result.catch(() => {});
    }
  }

  browser.action.onClicked.addListener(() => {
    ignoreFailure(browser.runtime.openOptionsPage());
  });

  ignoreFailure(browser.action.setBadgeBackgroundColor({ color: '#0A66C2' }));
  if (browser.action.setBadgeTextColor) {
    ignoreFailure(browser.action.setBadgeTextColor({ color: '#FFFFFF' }));
  }

  function badgeText(hidden) {
    if (!hidden || hidden <= 0) return '';
    return hidden > 999 ? '999+' : String(hidden);
  }

  browser.runtime.onMessage.addListener((message, sender) => {
    if (!message || message.type !== 'ljf:badge') return undefined;

    const tabId = sender.tab && sender.tab.id;
    if (tabId === undefined) return undefined;

    const paused = Boolean(message.paused);

    ignoreFailure(
      browser.action.setBadgeText({
        tabId,
        text: paused ? '' : badgeText(Number(message.hidden) || 0),
      })
    );
    ignoreFailure(
      browser.action.setTitle({
        tabId,
        title: paused ? 'LinkedIn Jobs Filter (paused)' : 'LinkedIn Jobs Filter',
      })
    );

    return undefined;
  });

  // Clear the count while a tab navigates; the content script reports a fresh
  // one once the LinkedIn page has rendered.
  browser.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo.status !== 'loading') return;

    ignoreFailure(browser.action.setBadgeText({ tabId, text: '' }));
    ignoreFailure(
      browser.action.setTitle({ tabId, title: 'LinkedIn Jobs Filter' })
    );
  });
})();
