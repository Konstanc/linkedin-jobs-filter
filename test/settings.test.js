'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const filters = require('../src/filters.js');

function loadSettings(initial = {}) {
  let stored = { ...initial };
  const listeners = [];

  globalThis.browser = {
    storage: {
      local: {
        async get(keys) {
          if (keys == null) return { ...stored };

          if (typeof keys === 'string') {
            return Object.prototype.hasOwnProperty.call(stored, keys)
              ? { [keys]: stored[keys] }
              : {};
          }

          if (Array.isArray(keys)) {
            const result = {};
            for (const key of keys) {
              if (Object.prototype.hasOwnProperty.call(stored, key)) {
                result[key] = stored[key];
              }
            }
            return result;
          }

          return { ...keys, ...stored };
        },
        async set(values) {
          stored = { ...stored, ...values };
        },
      },
      onChanged: {
        addListener(listener) {
          listeners.push(listener);
        },
      },
    },
  };

  delete require.cache[require.resolve('../src/settings.js')];
  require('../src/settings.js');

  return globalThis.LJF.settings;
}

test('settings defaults are the filters DEFAULTS, not a copy', () => {
  const settings = loadSettings();

  assert.equal(settings.DEFAULTS, filters.DEFAULTS);
  assert.deepEqual(settings.get().hide, ['onsite', 'hybrid', 'unknown']);
  assert.equal(settings.get().paused, false);
  assert.equal(settings.get().debug, false);
});

test('load fills keys missing from storage with defaults', async () => {
  const settings = loadSettings({ hide: ['remote', 'not-a-type'] });

  const loaded = await settings.load();

  assert.deepEqual(loaded.hide, ['remote']);
  assert.equal(loaded.paused, false);
  assert.equal(loaded.debug, false);
});

test('save validates hide types and persists flags', async () => {
  const settings = loadSettings();

  const next = await settings.save({
    hide: ['remote', 'not-a-type', 'hybrid'],
    paused: true,
    debug: true,
  });

  assert.deepEqual(next.hide, ['remote', 'hybrid']);
  assert.equal(next.paused, true);
  assert.equal(next.debug, true);
});
