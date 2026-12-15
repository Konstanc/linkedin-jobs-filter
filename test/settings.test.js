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
  assert.equal(settings.get().defaultEnabled, true);
  assert.equal(settings.get().expandDescriptions, false);
  assert.deepEqual(settings.get().customLabels, {
    remote: [],
    hybrid: [],
    onsite: [],
  });
});

test('load fills keys missing from storage with defaults', async () => {
  const settings = loadSettings({ hide: ['remote', 'not-a-type'] });

  const loaded = await settings.load();

  assert.deepEqual(loaded.hide, ['remote']);
  assert.equal(loaded.paused, false);
  assert.equal(loaded.debug, false);
  assert.equal(loaded.defaultEnabled, true);
  assert.equal(loaded.expandDescriptions, false);
  assert.deepEqual(loaded.customLabels, {
    remote: [],
    hybrid: [],
    onsite: [],
  });
});

test('load sanitizes custom labels', async () => {
  const settings = loadSettings({
    customLabels: {
      remote: [' Homeoffice ', '', 'Homeoffice', 42],
      hybrid: 'not-an-array',
      onsite: ['Vor Ort'],
    },
  });

  const loaded = await settings.load();

  assert.deepEqual(loaded.customLabels, {
    remote: ['Homeoffice'],
    hybrid: [],
    onsite: ['Vor Ort'],
  });
});

test('load reads defaultEnabled from storage', async () => {
  const settings = loadSettings({ defaultEnabled: false });

  const loaded = await settings.load();

  assert.equal(loaded.defaultEnabled, false);
});

test('load reads expandDescriptions from storage', async () => {
  const settings = loadSettings({ expandDescriptions: true });

  const loaded = await settings.load();

  assert.equal(loaded.expandDescriptions, true);
});

test('save validates hide types and persists flags', async () => {
  const settings = loadSettings();

  const next = await settings.save({
    hide: ['remote', 'not-a-type', 'hybrid'],
    paused: true,
    debug: true,
    defaultEnabled: false,
    expandDescriptions: true,
    customLabels: {
      remote: ['Au bureau'],
      hybrid: ['Mixte', 'mixte'],
      onsite: ['Sur place'],
    },
  });

  assert.deepEqual(next.hide, ['remote', 'hybrid']);
  assert.equal(next.paused, true);
  assert.equal(next.debug, true);
  assert.equal(next.defaultEnabled, false);
  assert.equal(next.expandDescriptions, true);
  assert.deepEqual(next.customLabels, {
    remote: ['Au bureau'],
    hybrid: ['Mixte'],
    onsite: ['Sur place'],
  });
});
