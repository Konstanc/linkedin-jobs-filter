/*
 * Filter settings, backed by browser.storage.local.
 *
 */
(function (root) {
  'use strict';

  const { DEFAULTS, REMOTE, HYBRID, ONSITE, UNKNOWN } = root.LJF;

  const VALID_TYPES = new Set([REMOTE, HYBRID, ONSITE, UNKNOWN]);
  const STORAGE_KEYS = ['hide', 'paused', 'debug', 'defaultEnabled'];
  const listeners = new Set();

  function defaults() {
    return {
      hide: [...DEFAULTS.hide],
      paused: DEFAULTS.paused,
      debug: DEFAULTS.debug,
      defaultEnabled: DEFAULTS.defaultEnabled,
    };
  }

  let current = defaults();

  function sanitize(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const hide = Array.isArray(source.hide)
      ? source.hide.filter((type) => VALID_TYPES.has(type))
      : [...DEFAULTS.hide];

    return {
      hide,
      paused: source.paused === true,
      debug: source.debug === true,
      defaultEnabled:
        typeof source.defaultEnabled === 'boolean'
          ? source.defaultEnabled
          : DEFAULTS.defaultEnabled,
    };
  }

  async function load() {
    const stored = await browser.storage.local.get(STORAGE_KEYS);
    current = sanitize(stored);
    return current;
  }

  async function save(partial) {
    const next = sanitize({ ...current, ...partial });
    current = next;

    await browser.storage.local.set({
      hide: next.hide,
      paused: next.paused,
      debug: next.debug,
      defaultEnabled: next.defaultEnabled,
    });

    return next;
  }

  function onChange(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;

    const next = { ...current };
    let changed = false;

    if (changes.hide) {
      next.hide = changes.hide.newValue;
      changed = true;
    }
    if (changes.paused) {
      next.paused = changes.paused.newValue;
      changed = true;
    }
    if (changes.debug) {
      next.debug = changes.debug.newValue;
      changed = true;
    }
    if (changes.defaultEnabled) {
      next.defaultEnabled = changes.defaultEnabled.newValue;
      changed = true;
    }
    if (!changed) return;

    current = sanitize(next);
    for (const listener of listeners) listener(current);
  });

  root.LJF.settings = {
    DEFAULTS,
    load,
    save,
    get: () => current,
    onChange,
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
