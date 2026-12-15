'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const repoRoot = path.resolve(__dirname, '..');
const read = (relative) => fs.readFileSync(path.join(repoRoot, relative), 'utf8');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const CARD_SELECTOR =
  'div[role="button"][componentkey^="job-card-component-ref-"]';
const TITLE_SELECTOR = 'p span:not([aria-hidden="true"])';
const EXPAND_BUTTON_SELECTOR = '[data-testid="expandable-text-button"]';
const JOBS_URL =
  'https://www.linkedin.com/jobs/search-results/?currentJobId=111';
const FEED_URL = 'https://www.linkedin.com/feed/';

function matchesSelector(element, selector) {
  if (selector === 'hr') return element.tagName === 'HR';

  if (selector === CARD_SELECTOR) {
    return (
      element.tagName === 'DIV' &&
      element.getAttribute('role') === 'button' &&
      String(element.getAttribute('componentkey') || '').startsWith(
        'job-card-component-ref-'
      )
    );
  }

  if (selector === TITLE_SELECTOR) {
    return (
      element.tagName === 'SPAN' &&
      element.parentElement !== null &&
      element.parentElement.tagName === 'P' &&
      element.getAttribute('aria-hidden') !== 'true'
    );
  }

  if (selector === EXPAND_BUTTON_SELECTOR) {
    return element.getAttribute('data-testid') === 'expandable-text-button';
  }

  return false;
}

class FakeElement {
  constructor(tagName, options = {}) {
    this.tagName = tagName.toUpperCase();
    this.attrs = { ...(options.attrs || {}) };
    this._text = options.text || '';
    this._children = [];
    this.parentElement = null;
    this.nextElementSibling = null;
    this.dataset = {};
    this._classes = new Set();
    this.clickCount = 0;

    this.classList = {
      add: (...names) => {
        for (const name of names) this._classes.add(name);
      },
      remove: (...names) => {
        for (const name of names) this._classes.delete(name);
      },
      contains: (name) => this._classes.has(name),
      toggle: (name, force) => {
        const next = force === undefined ? !this._classes.has(name) : force;
        if (next) this._classes.add(name);
        else this._classes.delete(name);
        return next;
      },
    };
  }

  append(...children) {
    for (const child of children) {
      child.parentElement = this;
      this._children.push(child);
    }

    this._children.forEach((child, index) => {
      child.nextElementSibling = this._children[index + 1] || null;
    });

    return this;
  }

  get children() {
    return this._children;
  }

  get firstElementChild() {
    return this._children[0] || null;
  }

  get textContent() {
    let text = this._text;
    for (const child of this._children) text += child.textContent;
    return text;
  }

  get innerText() {
    const lines = [];

    const visit = (node) => {
      if (node.tagName === 'P') {
        const text = node.textContent.trim();
        if (text) lines.push(text);
        return;
      }
      for (const child of node._children) visit(child);
    };

    visit(this);
    return lines.join('\n');
  }

  setText(text) {
    this._text = text;
    return this;
  }

  click() {
    this.clickCount += 1;
  }

  getAttribute(name) {
    return Object.prototype.hasOwnProperty.call(this.attrs, name)
      ? this.attrs[name]
      : null;
  }

  removeAttribute(name) {
    delete this.attrs[name];
  }

  matches(selector) {
    return matchesSelector(this, selector);
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }

  querySelectorAll(selector) {
    const results = [];

    const visit = (node) => {
      for (const child of node._children) {
        if (matchesSelector(child, selector)) results.push(child);
        visit(child);
      }
    };

    visit(this);
    return results;
  }
}

function buildCard(id, title, company, location) {
  const card = new FakeElement('div', {
    attrs: {
      role: 'button',
      componentkey: `job-card-component-ref-${id}`,
    },
  });
  const cardInner = new FakeElement('div', {
    attrs: { componentkey: `job-card-component-ref-${id}` },
  });

  const titleElement = new FakeElement('p');
  titleElement.append(
    new FakeElement('span', { text: title }),
    new FakeElement('span', { attrs: { 'aria-hidden': 'true' }, text: title })
  );

  const companyElement = new FakeElement('p', { text: company });
  const locationElement = new FakeElement('p', { text: location });

  cardInner.append(titleElement, companyElement, locationElement);
  card.append(cardInner);

  const displayContents = new FakeElement('div');
  displayContents.append(card);

  const borderedBox = new FakeElement('div');
  borderedBox.append(displayContents);

  const item = new FakeElement('div');
  item.append(borderedBox);

  return { card, item, locationElement };
}

function buildDocument() {
  const list = new FakeElement('div', { attrs: { role: 'list' } });
  const cards = [];
  const items = [];
  const dividers = [];
  const locations = [];

  const definitions = [
    [111, 'Frontend developer', 'Acme', 'Vilnius (Hybrid)'],
    [222, 'Backend developer', 'Beta', 'Vilnius (Remote)'],
    [333, 'Full stack developer', 'Gamma', 'Vilnius'],
    [444, 'Platform engineer', 'Delta', 'Riga (Remote)'],
  ];

  for (const [id, title, company, location] of definitions) {
    const built = buildCard(id, title, company, location);
    const divider = new FakeElement('hr');

    list.append(built.item, divider);
    cards.push(built.card);
    items.push(built.item);
    dividers.push(divider);
    locations.push(built.locationElement);
  }

  const details = new FakeElement('div');
  const expandButtons = [
    new FakeElement('button', {
      attrs: { 'data-testid': 'expandable-text-button' },
      text: '… more',
    }),
    new FakeElement('button', {
      attrs: { 'data-testid': 'expandable-text-button' },
      text: '… more',
    }),
  ];
  details.append(...expandButtons);

  const body = new FakeElement('body');
  body.append(list, details);

  const documentElement = new FakeElement('html');
  documentElement.append(body);

  return {
    body,
    documentElement,
    cards,
    items,
    dividers,
    locations,
    expandButtons,
  };
}

function makeStorage(initial, beforeGet) {
  let stored = { ...initial };
  const listeners = [];

  return {
    local: {
      async get(keys) {
        if (beforeGet) await beforeGet();
        if (keys == null) return { ...stored };
        if (typeof keys === 'string') {
          return Object.prototype.hasOwnProperty.call(stored, keys)
            ? { [keys]: stored[keys] }
            : {};
        }
        if (Array.isArray(keys)) {
          const out = {};
          for (const key of keys) {
            if (Object.prototype.hasOwnProperty.call(stored, key)) {
              out[key] = stored[key];
            }
          }
          return out;
        }
        return { ...keys, ...stored };
      },
      async set(values) {
        const changes = {};
        for (const [key, value] of Object.entries(values)) {
          changes[key] = { oldValue: stored[key], newValue: value };
          stored[key] = value;
        }
        for (const listener of listeners.slice()) listener(changes, 'local');
      },
    },
    onChanged: {
      addListener(listener) {
        listeners.push(listener);
      },
    },
  };
}

function createHarness(options = {}) {
  const {
    body,
    documentElement,
    cards,
    items,
    dividers,
    locations,
    expandButtons,
  } = buildDocument();
  const badgeMessages = [];
  const messageListeners = [];
  const intervalCallbacks = [];
  const observers = [];
  const timeouts = new Map();
  let nextTimeoutId = 1;
  let releaseSettings = null;
  let notifySettingsRequest = null;

  const settingsRequested = new Promise((resolve) => {
    notifySettingsRequest = resolve;
  });
  const settingsGate = options.holdSettings
    ? new Promise((resolve) => {
        releaseSettings = resolve;
      })
    : null;

  const sessionData = new Map(Object.entries(options.sessionData || {}));
  if (options.disabled) sessionData.set('ljf:tab-disabled', 'disabled');
  const sessionStorage = {
    getItem: (key) => (sessionData.has(key) ? sessionData.get(key) : null),
    setItem: (key, value) => sessionData.set(key, String(value)),
    removeItem: (key) => sessionData.delete(key),
  };

  const location = {
    href: options.url || JOBS_URL,
    pathname: new URL(options.url || JOBS_URL).pathname,
  };

  const document = {
    body,
    documentElement,
    querySelectorAll: (selector) => documentElement.querySelectorAll(selector),
    addEventListener() {},
  };

  const storage = makeStorage(options.settings || {}, async () => {
    if (!settingsGate) return;
    notifySettingsRequest();
    await settingsGate;
  });
  const browser = {
    storage,
    runtime: {
      sendMessage(message) {
        if (message.type === 'ljf:badge') badgeMessages.push(message);
        return Promise.resolve();
      },
      onMessage: {
        addListener(listener) {
          messageListeners.push(listener);
        },
      },
    },
  };

  class FakeMutationObserver {
    constructor(callback) {
      this.callback = callback;
      this.connected = false;
      observers.push(this);
    }

    observe() {
      this.connected = true;
    }

    disconnect() {
      this.connected = false;
    }

    trigger() {
      if (this.connected) this.callback([]);
    }
  }

  function trackedSetTimeout(callback, delay) {
    const id = nextTimeoutId;
    nextTimeoutId += 1;
    timeouts.set(
      id,
      setTimeout(() => {
        timeouts.delete(id);
        callback();
      }, delay)
    );
    return id;
  }

  function trackedClearTimeout(id) {
    const handle = timeouts.get(id);
    if (handle) {
      clearTimeout(handle);
      timeouts.delete(id);
    }
  }

  const context = vm.createContext({
    console: {
      debug() {},
      log() {},
      warn() {},
      error() {},
    },
    browser,
    document,
    location,
    sessionStorage,
    MutationObserver: FakeMutationObserver,
    setTimeout: trackedSetTimeout,
    clearTimeout: trackedClearTimeout,
    setInterval(callback) {
      intervalCallbacks.push(callback);
      return intervalCallbacks.length;
    },
    clearInterval() {},
  });

  for (const file of [
    'src/filters.js',
    'src/extract.js',
    'src/settings.js',
    'src/content.js',
  ]) {
    vm.runInContext(read(file), context, { filename: file });
  }

  const hiddenFlags = () =>
    items.map((item) => item.classList.contains('ljf-hidden'));
  const hrFlags = () =>
    dividers.map((divider) => divider.classList.contains('ljf-hidden'));

  const popupGet = () => messageListeners[0]({ type: 'ljf:popup-get' });

  const setDisabled = (disabled) =>
    messageListeners[0]({
      type: 'ljf:set-tab-disabled',
      disabled,
    });

  const go = (url) => {
    location.href = url;
    location.pathname = new URL(url).pathname;
    const callback = intervalCallbacks[intervalCallbacks.length - 1];
    if (callback) callback();
  };

  return {
    document,
    storage,
    sessionStorage,
    badgeMessages,
    items,
    dividers,
    locations,
    expandButtons,
    hiddenFlags,
    hrFlags,
    popupGet,
    setDisabled,
    go,
    settingsRequested,
    releaseSettings: () => releaseSettings && releaseSettings(),
    notifyMutation() {
      for (const observer of observers) observer.trigger();
    },
    close() {
      for (const handle of timeouts.values()) clearTimeout(handle);
      timeouts.clear();
      for (const observer of observers) observer.disconnect();
    },
  };
}

test('reports hidden cards, dividers, and popup state', async () => {
  const tab = createHarness();
  await wait(50);

  assert.equal(tab.items.length, 4);
  assert.equal(tab.dividers.length, 4);
  assert.deepEqual(tab.hiddenFlags(), [true, false, true, false]);
  assert.deepEqual(tab.hrFlags(), [true, false, true, false]);
  assert.equal(tab.document.documentElement.dataset.ljfHidden, '2');

  const badge = tab.badgeMessages.at(-1);
  assert.equal(badge.type, 'ljf:badge');
  assert.equal(badge.hidden, 2);
  assert.equal(badge.paused, false);
  assert.equal(badge.disabled, false);

  const state = await tab.popupGet();
  assert.deepEqual({ ...state }, {
    ok: true,
    onJobsPage: true,
    disabled: false,
    paused: false,
    hidden: 2,
    marked: 0,
  });

  tab.close();
});

test('waits for startup before answering popup messages', async () => {
  const tab = createHarness({ holdSettings: true });
  let settled = false;

  const pending = tab.popupGet().then((state) => {
    settled = true;
    return state;
  });

  await tab.settingsRequested;
  await wait(15);
  assert.equal(settled, false);

  tab.releaseSettings();
  const state = await pending;

  assert.equal(settled, true);
  assert.equal(state.ok, true);
  assert.equal(state.onJobsPage, true);
  assert.equal(state.disabled, false);

  tab.close();
});

test('toggles off and on for the tab and keeps it off across SPA navigation', async () => {
  const tab = createHarness();
  await wait(50);

  let state = await tab.setDisabled(true);
  assert.equal(state.disabled, true);
  assert.equal(state.hidden, 0);
  assert.deepEqual(tab.hiddenFlags(), [false, false, false, false]);
  assert.equal(tab.sessionStorage.getItem('ljf:tab-disabled'), 'disabled');
  assert.equal(tab.badgeMessages.at(-1).disabled, true);
  assert.equal(tab.badgeMessages.at(-1).hidden, 0);

  tab.go(FEED_URL);
  await wait(10);
  assert.deepEqual(tab.hiddenFlags(), [false, false, false, false]);
  assert.equal(tab.badgeMessages.at(-1).disabled, true);

  tab.go(JOBS_URL);
  await wait(10);
  assert.deepEqual(tab.hiddenFlags(), [false, false, false, false]);
  assert.equal(tab.badgeMessages.at(-1).disabled, true);

  state = await tab.popupGet();
  assert.equal(state.disabled, true);
  assert.equal(state.hidden, 0);

  state = await tab.setDisabled(false);
  assert.equal(state.disabled, false);
  assert.equal(state.hidden, 2);
  assert.deepEqual(tab.hiddenFlags(), [true, false, true, false]);
  assert.equal(tab.sessionStorage.getItem('ljf:tab-disabled'), 'enabled');
  assert.equal(tab.badgeMessages.at(-1).disabled, false);
  assert.equal(tab.badgeMessages.at(-1).hidden, 2);

  tab.close();
});

test('starts disabled from the persisted per-tab state', async () => {
  const tab = createHarness({ disabled: true });
  await wait(50);

  assert.deepEqual(tab.hiddenFlags(), [false, false, false, false]);
  assert.equal(tab.badgeMessages.at(-1).disabled, true);

  let state = await tab.popupGet();
  assert.equal(state.disabled, true);
  assert.equal(state.hidden, 0);

  state = await tab.setDisabled(false);
  assert.equal(state.disabled, false);
  assert.equal(state.hidden, 2);
  assert.deepEqual(tab.hiddenFlags(), [true, false, true, false]);

  tab.close();
});

test('allows the switch on non-jobs LinkedIn pages without filtering', async () => {
  const tab = createHarness({ url: FEED_URL });
  await wait(50);

  assert.deepEqual(tab.hiddenFlags(), [false, false, false, false]);

  let state = await tab.popupGet();
  assert.equal(state.onJobsPage, false);
  assert.equal(state.disabled, false);
  assert.equal(state.hidden, 0);

  state = await tab.setDisabled(true);
  assert.equal(state.disabled, true);
  assert.equal(tab.badgeMessages.at(-1).disabled, true);

  state = await tab.setDisabled(false);
  assert.equal(state.disabled, false);
  assert.equal(tab.badgeMessages.at(-1).disabled, false);

  tab.close();
});

test('starts disabled when the default is off and enables the tab on request', async () => {
  const tab = createHarness({ settings: { defaultEnabled: false } });
  await wait(50);

  assert.deepEqual(tab.hiddenFlags(), [false, false, false, false]);
  assert.equal(tab.badgeMessages.at(-1).disabled, true);

  let state = await tab.popupGet();
  assert.equal(state.disabled, true);
  assert.equal(state.hidden, 0);

  state = await tab.setDisabled(false);
  assert.equal(state.disabled, false);
  assert.equal(state.hidden, 2);
  assert.equal(tab.sessionStorage.getItem('ljf:tab-disabled'), 'enabled');
  assert.deepEqual(tab.hiddenFlags(), [true, false, true, false]);
  assert.equal(tab.badgeMessages.at(-1).disabled, false);

  tab.close();
});

test('changing the default applies to newly loaded tabs, not open tabs', async () => {
  const openTab = createHarness();
  await wait(50);
  assert.deepEqual(openTab.hiddenFlags(), [true, false, true, false]);

  await openTab.storage.local.set({ defaultEnabled: false });
  await wait(10);

  assert.deepEqual(openTab.hiddenFlags(), [true, false, true, false]);
  let state = await openTab.popupGet();
  assert.equal(state.disabled, false);
  openTab.close();

  const newTab = createHarness({ settings: { defaultEnabled: false } });
  await wait(50);
  assert.deepEqual(newTab.hiddenFlags(), [false, false, false, false]);
  state = await newTab.popupGet();
  assert.equal(state.disabled, true);
  newTab.close();
});

test('a manual popup choice overrides the default after reload', async () => {
  const first = createHarness({ settings: { defaultEnabled: false } });
  await wait(50);
  await first.setDisabled(false);

  const saved = first.sessionStorage.getItem('ljf:tab-disabled');
  assert.equal(saved, 'enabled');
  first.close();

  const reloaded = createHarness({
    settings: { defaultEnabled: false },
    sessionData: { 'ljf:tab-disabled': saved },
  });
  await wait(50);

  assert.deepEqual(reloaded.hiddenFlags(), [true, false, true, false]);
  const state = await reloaded.popupGet();
  assert.equal(state.disabled, false);
  assert.equal(state.hidden, 2);

  reloaded.close();
});

test('uses custom workplace labels from settings and applies changes live', async () => {
  const tab = createHarness();
  await wait(50);
  assert.deepEqual(tab.hiddenFlags(), [true, false, true, false]);

  await tab.storage.local.set({
    customLabels: { remote: ['Vilnius'], hybrid: [], onsite: [] },
  });
  await wait(10);

  // Card 333 has the bare location "Vilnius", now treated as remote.
  assert.deepEqual(tab.hiddenFlags(), [true, false, false, false]);
  assert.equal(tab.badgeMessages.at(-1).hidden, 1);

  tab.close();
});

test('re-evaluates a card when its text changes asynchronously', async () => {
  const tab = createHarness();
  await wait(50);

  tab.locations[2].setText('Vilnius (Remote)');
  tab.notifyMutation();
  await wait(200);

  assert.deepEqual(tab.hiddenFlags(), [true, false, false, false]);
  assert.equal(tab.badgeMessages.at(-1).hidden, 1);

  tab.close();
});

test('expands descriptions only when the option is enabled', async () => {
  const off = createHarness();
  await wait(50);
  assert.deepEqual(
    off.expandButtons.map((button) => button.clickCount),
    [0, 0]
  );
  off.close();

  const on = createHarness({ settings: { expandDescriptions: true } });
  await wait(50);
  assert.deepEqual(
    on.expandButtons.map((button) => button.clickCount),
    [1, 1]
  );
  on.close();
});

test('clicks each expand button once, including newly rendered descriptions', async () => {
  const tab = createHarness({ settings: { expandDescriptions: true } });
  await wait(50);

  // Re-applying over unchanged buttons must not click them again.
  tab.notifyMutation();
  await wait(200);
  assert.deepEqual(
    tab.expandButtons.map((button) => button.clickCount),
    [1, 1]
  );

  const nextButton = new FakeElement('button', {
    attrs: { 'data-testid': 'expandable-text-button' },
    text: '… more',
  });
  tab.document.body.append(nextButton);
  tab.notifyMutation();
  await wait(200);

  assert.equal(nextButton.clickCount, 1);

  tab.close();
});

test('keeps the scroll position when expanding descriptions', async () => {
  const tab = createHarness({ settings: { expandDescriptions: true } });
  const scrollContainer = tab.expandButtons[0].parentElement;
  scrollContainer.scrollTop = 42;
  scrollContainer.scrollLeft = 0;

  for (const button of tab.expandButtons) {
    button.click = function () {
      this.clickCount += 1;
      // Simulate LinkedIn/browser scrolling the details pane to the bottom.
      scrollContainer.scrollTop = 900;
    };
  }

  await wait(50);

  assert.deepEqual(
    tab.expandButtons.map((button) => button.clickCount),
    [1, 1]
  );
  assert.equal(scrollContainer.scrollTop, 42);

  tab.close();
});

test('applies the expand descriptions option live and respects tab state', async () => {
  const tab = createHarness();
  await wait(50);
  assert.deepEqual(
    tab.expandButtons.map((button) => button.clickCount),
    [0, 0]
  );

  await tab.storage.local.set({ expandDescriptions: true });
  await wait(10);
  assert.deepEqual(
    tab.expandButtons.map((button) => button.clickCount),
    [1, 1]
  );

  await tab.setDisabled(true);
  const offButton = new FakeElement('button', {
    attrs: { 'data-testid': 'expandable-text-button' },
    text: '… more',
  });
  tab.document.body.append(offButton);
  await wait(200);
  assert.equal(offButton.clickCount, 0);

  await tab.setDisabled(false);
  assert.equal(offButton.clickCount, 1);

  tab.close();
});
