/*
 * Popup: shows the active tab's state and toggles the extension on or off for
 * that tab only. The content script owns the state (persisted in sessionStorage
 * for that tab) and reports the badge itself.
 */
(function () {
  'use strict';

  const statusElement = document.getElementById('status');
  const enabledInput = document.getElementById('enabled');
  const settingsButton = document.getElementById('settings');

  let tabId = null;
  let busy = false;
  let lastKnownChecked = null;

  function plural(count, singular, pluralForm) {
    return count === 1 ? singular : pluralForm;
  }

  function isLinkedInUrl(url) {
    return (
      typeof url === 'string' && url.startsWith('https://www.linkedin.com/')
    );
  }

  function render(state) {
    busy = false;
    enabledInput.disabled = false;

    const checked = !state.disabled;
    enabledInput.checked = checked;
    lastKnownChecked = checked;

    if (state.disabled) {
      statusElement.textContent = 'Off for this tab';
      return;
    }

    if (!state.onJobsPage) {
      statusElement.textContent = 'On for this tab - not a LinkedIn Jobs page';
      return;
    }

    if (state.paused) {
      statusElement.textContent =
        state.marked > 0
          ? `Marking ${state.marked} filtered ${plural(state.marked, 'job', 'jobs')} instead of hiding`
          : 'No matching jobs to mark on this page';
      return;
    }

    statusElement.textContent =
      state.hidden > 0
        ? `${state.hidden} ${plural(state.hidden, 'job', 'jobs')} hidden on this page`
        : 'No matching jobs on this page';
  }

  function showUnavailable(message) {
    busy = false;
    enabledInput.disabled = true;
    enabledInput.checked = false;
    lastKnownChecked = null;
    statusElement.textContent = message;
  }

  function showError(message) {
    busy = false;
    enabledInput.disabled = false;
    if (lastKnownChecked !== null) {
      enabledInput.checked = lastKnownChecked;
    }
    statusElement.textContent = message;
  }

  function readState() {
    return browser.tabs.sendMessage(tabId, { type: 'ljf:popup-get' });
  }

  async function init() {
    try {
      const tabs = await browser.tabs.query({
        active: true,
        currentWindow: true,
      });
      const tab = tabs[0];
      if (!tab) {
        showUnavailable('No active tab');
        return;
      }

      tabId = tab.id;

      if (!isLinkedInUrl(tab.url)) {
        showUnavailable('Open a LinkedIn page to use this switch');
        return;
      }

      render(await readState());
    } catch (error) {
      // The content script is not connected yet (for example after reloading
      // the extension); the persisted state will load with the page.
      showUnavailable('Reload this page to connect');
    }
  }

  enabledInput.addEventListener('change', async () => {
    if (busy || tabId === null) return;

    busy = true;
    enabledInput.disabled = true;

    try {
      render(
        await browser.tabs.sendMessage(tabId, {
          type: 'ljf:set-tab-disabled',
          disabled: !enabledInput.checked,
        })
      );
    } catch (error) {
      console.error('[ljf] could not update tab state', error);
      showError('Could not update this tab - try again');
    }
  });

  settingsButton.addEventListener('click', () => {
    browser.runtime.openOptionsPage().catch((error) => {
      console.error('[ljf] could not open options', error);
    });
  });

  init();
})();
