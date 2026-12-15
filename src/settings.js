/*
 * Filter settings, backed by browser.storage.local.
 *
 */
(function (root) {
  'use strict';

  const { DEFAULTS, REMOTE, HYBRID, ONSITE, UNKNOWN } = root.LJF;

  const VALID_TYPES = new Set([REMOTE, HYBRID, ONSITE, UNKNOWN]);
  const CUSTOM_LABEL_TYPES = [REMOTE, HYBRID, ONSITE];
  const STORAGE_KEYS = [
    'hide',
    'paused',
    'debug',
    'defaultEnabled',
    'expandDescriptions',
    'customLabels',
  ];
  const listeners = new Set();

  function sanitizeCustomLabels(raw) {
    const source =
      raw && typeof raw === 'object' ? raw : DEFAULTS.customLabels;
    const result = {};

    for (const type of CUSTOM_LABEL_TYPES) {
      const labels = Array.isArray(source[type]) ? source[type] : [];
      const seen = new Set();
      const cleaned = [];

      for (const label of labels) {
        if (typeof label !== 'string') continue;
        const trimmed = label.trim();
        if (!trimmed) continue;
        const key = trimmed.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        cleaned.push(trimmed);
      }

      result[type] = cleaned;
    }

    return result;
  }

  function defaults() {
    return {
      hide: [...DEFAULTS.hide],
      paused: DEFAULTS.paused,
      debug: DEFAULTS.debug,
      defaultEnabled: DEFAULTS.defaultEnabled,
      expandDescriptions: DEFAULTS.expandDescriptions,
      customLabels: sanitizeCustomLabels(DEFAULTS.customLabels),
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
      expandDescriptions: source.expandDescriptions === true,
      customLabels: sanitizeCustomLabels(source.customLabels),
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
      expandDescriptions: next.expandDescriptions,
      customLabels: next.customLabels,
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
    if (changes.expandDescriptions) {
      next.expandDescriptions = changes.expandDescriptions.newValue;
      changed = true;
    }
    if (changes.customLabels) {
      next.customLabels = changes.customLabels.newValue;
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
