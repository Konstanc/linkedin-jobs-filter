'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

function createHarness() {
  const calls = [];
  const runtimeListeners = [];
  const updatedListeners = [];

  globalThis.browser = {
    action: {
      setBadgeBackgroundColor(args) {
        calls.push({ method: 'setBadgeBackgroundColor', args });
        return Promise.resolve();
      },
      setBadgeTextColor(args) {
        calls.push({ method: 'setBadgeTextColor', args });
        return Promise.resolve();
      },
      setBadgeText(args) {
        calls.push({ method: 'setBadgeText', args });
        return Promise.resolve();
      },
      setTitle(args) {
        calls.push({ method: 'setTitle', args });
        return Promise.resolve();
      },
    },
    runtime: {
      onMessage: {
        addListener(listener) {
          runtimeListeners.push(listener);
        },
      },
    },
    tabs: {
      onUpdated: {
        addListener(listener) {
          updatedListeners.push(listener);
        },
      },
    },
  };

  delete require.cache[require.resolve('../src/background.js')];
  require('../src/background.js');

  function sendMessage(message, sender = {}) {
    for (const listener of runtimeListeners) {
      listener(message, sender);
    }
  }

  function lastCall(method, tabId) {
    for (let i = calls.length - 1; i >= 0; i -= 1) {
      const call = calls[i];
      if (call.method === method && call.args.tabId === tabId) {
        return call.args;
      }
    }
    return undefined;
  }

  function triggerUpdated(tabId, changeInfo) {
    for (const listener of updatedListeners) listener(tabId, changeInfo);
  }

  return { sendMessage, lastCall, triggerUpdated };
}

test('badge renderer distinguishes normal, paused, and disabled states', () => {
  const h = createHarness();

  h.sendMessage(
    { type: 'ljf:badge', hidden: 3, paused: false, disabled: false },
    { tab: { id: 11 } }
  );
  assert.equal(h.lastCall('setBadgeText', 11).text, '3');
  assert.equal(h.lastCall('setTitle', 11).title, 'LinkedIn Jobs Filter');
  assert.equal(h.lastCall('setBadgeBackgroundColor', 11).color, '#0A66C2');

  h.sendMessage(
    { type: 'ljf:badge', hidden: 3, paused: true, disabled: false },
    { tab: { id: 11 } }
  );
  assert.equal(h.lastCall('setBadgeText', 11).text, '');
  assert.equal(
    h.lastCall('setTitle', 11).title,
    'LinkedIn Jobs Filter (paused)'
  );

  h.sendMessage(
    { type: 'ljf:badge', hidden: 3, paused: true, disabled: true },
    { tab: { id: 11 } }
  );
  assert.equal(h.lastCall('setBadgeText', 11).text, 'OFF');
  assert.equal(
    h.lastCall('setTitle', 11).title,
    'LinkedIn Jobs Filter (off for this tab)'
  );
  assert.equal(h.lastCall('setBadgeBackgroundColor', 11).color, '#6B7280');
});

test('ignores badge messages without a sender tab', () => {
  const h = createHarness();

  h.sendMessage({ type: 'ljf:badge', hidden: 3, paused: false });
  h.sendMessage({ type: 'other' }, { tab: { id: 11 } });

  assert.equal(h.lastCall('setBadgeText', 11), undefined);
});

test('navigation clears the badge and resets title and color', () => {
  const h = createHarness();

  h.triggerUpdated(9, { status: 'loading' });
  assert.equal(h.lastCall('setBadgeText', 9).text, '');
  assert.equal(h.lastCall('setTitle', 9).title, 'LinkedIn Jobs Filter');
  assert.equal(h.lastCall('setBadgeBackgroundColor', 9).color, '#0A66C2');

  h.sendMessage(
    { type: 'ljf:badge', hidden: 4, paused: false, disabled: false },
    { tab: { id: 9 } }
  );
  h.triggerUpdated(9, { status: 'complete' });
  assert.equal(h.lastCall('setBadgeText', 9).text, '4');
});
