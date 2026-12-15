'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function makeElement() {
  return {
    textContent: '',
    disabled: false,
    checked: false,
    listeners: {},
    addEventListener(type, listener) {
      this.listeners[type] = listener;
    },
    trigger(type) {
      return this.listeners[type]();
    },
  };
}

function createHarness(options = {}) {
  const elements = {
    status: makeElement(),
    enabled: makeElement(),
    settings: makeElement(),
  };
  const tabsMessages = [];

  globalThis.document = {
    getElementById(id) {
      return elements[id];
    },
  };

  globalThis.browser = {
    tabs: {
      async query() {
        return options.tab ? [options.tab] : [];
      },
      async sendMessage(tabId, message) {
        tabsMessages.push({ tabId, message });
        if (options.onContentMessage) {
          return options.onContentMessage(tabId, message);
        }
        throw new Error('Receiving end does not exist');
      },
    },
    runtime: {
      openOptionsPage() {
        return Promise.resolve();
      },
    },
  };

  delete require.cache[require.resolve('../src/popup.js')];
  require('../src/popup.js');

  return { elements, tabsMessages };
}

function contentState(overrides = {}) {
  return {
    ok: true,
    onJobsPage: true,
    disabled: false,
    paused: false,
    hidden: 2,
    marked: 0,
    ...overrides,
  };
}

test('popup renders the content script state', async () => {
  const h = createHarness({
    tab: { id: 1, url: 'https://www.linkedin.com/jobs/' },
    onContentMessage: () => contentState(),
  });

  await delay(0);

  assert.equal(h.elements.enabled.disabled, false);
  assert.equal(h.elements.enabled.checked, true);
  assert.equal(h.elements.status.textContent, '2 jobs hidden on this page');
  assert.deepEqual(h.tabsMessages[0], {
    tabId: 1,
    message: { type: 'ljf:popup-get' },
  });
});

test('popup renders paused marking status', async () => {
  const h = createHarness({
    tab: { id: 1, url: 'https://www.linkedin.com/jobs/' },
    onContentMessage: () =>
      contentState({ paused: true, hidden: 0, marked: 1 }),
  });

  await delay(0);

  assert.equal(
    h.elements.status.textContent,
    'Marking 1 filtered job instead of hiding'
  );
});

test('popup toggles through the content script and renders its response', async () => {
  let disabled = false;
  const h = createHarness({
    tab: { id: 7, url: 'https://www.linkedin.com/jobs/' },
    onContentMessage(tabId, message) {
      if (message.type === 'ljf:set-tab-disabled') {
        disabled = message.disabled;
      }
      return contentState({ disabled, hidden: disabled ? 0 : 2 });
    },
  });

  await delay(0);
  assert.equal(h.elements.enabled.checked, true);

  h.elements.enabled.checked = false;
  await h.elements.enabled.trigger('change');

  assert.deepEqual(h.tabsMessages[1], {
    tabId: 7,
    message: { type: 'ljf:set-tab-disabled', disabled: true },
  });
  assert.equal(h.elements.enabled.checked, false);
  assert.equal(h.elements.status.textContent, 'Off for this tab');

  h.elements.enabled.checked = true;
  await h.elements.enabled.trigger('change');

  assert.deepEqual(h.tabsMessages[2], {
    tabId: 7,
    message: { type: 'ljf:set-tab-disabled', disabled: false },
  });
  assert.equal(h.elements.enabled.checked, true);
  assert.equal(h.elements.status.textContent, '2 jobs hidden on this page');
});

test('popup asks for a reload when the content script is unavailable', async () => {
  const h = createHarness({
    tab: { id: 1, url: 'https://www.linkedin.com/jobs/' },
  });

  await delay(0);

  assert.equal(h.elements.enabled.disabled, true);
  assert.equal(h.elements.enabled.checked, false);
  assert.equal(h.elements.status.textContent, 'Reload this page to connect');
});

test('popup restores the switch and stays usable after a toggle failure', async () => {
  const h = createHarness({
    tab: { id: 1, url: 'https://www.linkedin.com/jobs/' },
    onContentMessage(tabId, message) {
      if (message.type === 'ljf:set-tab-disabled') {
        throw new Error('write failed');
      }
      return contentState();
    },
  });

  await delay(0);
  assert.equal(h.elements.enabled.checked, true);

  h.elements.enabled.checked = false;

  const originalError = console.error;
  console.error = () => {};
  try {
    await h.elements.enabled.trigger('change');
  } finally {
    console.error = originalError;
  }

  assert.equal(h.elements.enabled.disabled, false);
  assert.equal(h.elements.enabled.checked, true);
  assert.equal(
    h.elements.status.textContent,
    'Could not update this tab - try again'
  );
});

test('popup disables the switch on non-LinkedIn pages', async () => {
  const h = createHarness({
    tab: { id: 3, url: 'https://example.com/' },
  });

  await delay(0);

  assert.equal(h.elements.enabled.disabled, true);
  assert.equal(h.elements.enabled.checked, false);
  assert.equal(
    h.elements.status.textContent,
    'Open a LinkedIn page to use this switch'
  );
  assert.equal(h.tabsMessages.length, 0);
});
