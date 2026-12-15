/*
 * Pure filtering logic.
 *
 * Loaded as a classic script in the content script (attaches to globalThis.LJF)
 * and exported via CommonJS so Node's test runner can require it directly.
 */
(function (root) {
  'use strict';

  const REMOTE = 'remote';
  const HYBRID = 'hybrid';
  const ONSITE = 'onsite';
  const UNKNOWN = 'unknown';

  // Labels are matched against a whole line (or a parenthesized suffix), never
  // against arbitrary substrings, so a title like "Remote Sensing Engineer" is
  // not misclassified.
  const LABELS = new Map();

  function normalizeKey(value) {
    return value
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ');
  }

  function addLabels(type, labels) {
    for (const label of labels) {
      LABELS.set(normalizeKey(label), type);
    }
  }

  // English
  addLabels(REMOTE, ['Remote', 'Work from home', 'WFH']);
  addLabels(HYBRID, ['Hybrid']);
  addLabels(ONSITE, ['On-site', 'On site', 'Onsite']);

  // German
  addLabels(REMOTE, ['Homeoffice', 'Home-Office', 'Telearbeit', 'Mobiles Arbeiten']);
  addLabels(HYBRID, ['Hybrid']);
  addLabels(ONSITE, ['Vor Ort', 'Vor-Ort', 'Präsenz', 'Im Büro']);

  // French
  addLabels(REMOTE, ['Télétravail', 'À distance', 'Distanciel', 'Travail à distance']);
  addLabels(HYBRID, ['Hybride']);
  addLabels(ONSITE, ['Sur site', 'Présentiel']);

  // Spanish
  addLabels(REMOTE, ['En remoto', 'Remoto', 'Teletrabajo', 'A distancia', 'Trabajo remoto']);
  addLabels(HYBRID, ['Híbrido']);
  addLabels(ONSITE, ['Presencial', 'En oficina']);

  // Italian
  addLabels(REMOTE, ['Da remoto', 'Remoto', 'Telelavoro', 'Lavoro da remoto']);
  addLabels(HYBRID, ['Ibrido']);
  addLabels(ONSITE, ['In sede', 'In presenza']);

  // Portuguese
  addLabels(REMOTE, ['Remoto', 'Trabalho remoto', 'Teletrabalho', 'À distância']);
  addLabels(HYBRID, ['Híbrido']);
  addLabels(ONSITE, ['Presencial', 'No local', 'No escritório']);

  // Dutch
  addLabels(REMOTE, ['Op afstand', 'Thuiswerken', 'Thuiswerk']);
  addLabels(HYBRID, ['Hybride', 'Hybride werken']);
  addLabels(ONSITE, ['Op locatie', 'Op kantoor', 'Aanwezig']);

  // Polish
  addLabels(REMOTE, ['Zdalna', 'Zdalnie', 'Praca zdalna']);
  addLabels(HYBRID, ['Hybrydowa', 'Hybrydowo', 'Praca hybrydowa']);
  addLabels(ONSITE, ['Stacjonarna', 'Stacjonarnie', 'Praca stacjonarna', 'Na miejscu']);

  const DEFAULTS = Object.freeze({
    hide: Object.freeze([ONSITE, HYBRID, UNKNOWN]),
    paused: false,
    debug: false,
    defaultEnabled: true,
    expandDescriptions: false,
    customLabels: Object.freeze({
      remote: Object.freeze([]),
      hybrid: Object.freeze([]),
      onsite: Object.freeze([]),
    }),
  });

  const PAREN_SUFFIX = /\(([^)]*)\)\s*$/;
  const LEADING_SEPARATOR = /\s+(?:in|·|\||–|-)\s+/i;

  function customLabelMap(customLabels) {
    if (!customLabels || typeof customLabels !== 'object') return null;

    const custom = new Map();
    for (const type of [REMOTE, HYBRID, ONSITE]) {
      const labels = customLabels[type];
      if (!Array.isArray(labels)) continue;
      for (const label of labels) {
        if (typeof label !== 'string') continue;
        const key = normalizeKey(label);
        if (key) custom.set(key, type);
      }
    }

    return custom;
  }

  function canonical(value, custom = null) {
    if (typeof value !== 'string') return null;

    const key = normalizeKey(value);
    if (!key) return null;
    if (custom && custom.has(key)) return custom.get(key);
    return LABELS.get(key) ?? null;
  }

  function detectWorkplaceType(lines, customLabels = null) {
    if (!Array.isArray(lines)) return null;

    const custom = customLabelMap(customLabels);

    for (const raw of lines) {
      if (typeof raw !== 'string') continue;

      const line = raw.trim();
      if (!line) continue;

      // "Berlin, Germany (Remote)"
      const parenthesized = line.match(PAREN_SUFFIX);
      if (parenthesized) {
        const fromParens = canonical(parenthesized[1], custom);
        if (fromParens) return fromParens;
      }

      // "Remote"
      const direct = canonical(line, custom);
      if (direct) return direct;

      // "Remote in United States", "On-site - Berlin"
      const leading = line.split(LEADING_SEPARATOR)[0];
      if (leading !== line) {
        const fromLeading = canonical(leading, custom);
        if (fromLeading) return fromLeading;
      }

      // "Remote (United States)"
      if (parenthesized) {
        const withoutParens = line.replace(PAREN_SUFFIX, '').trim();
        const fromPrefix = canonical(withoutParens, custom);
        if (fromPrefix) return fromPrefix;
      }
    }

    return null;
  }

  function shouldHide(job, rules = DEFAULTS) {
    if (!job || typeof job !== 'object') return false;

    const type = job.workplaceType || UNKNOWN;
    const hidden = Array.isArray(rules?.hide) ? rules.hide : DEFAULTS.hide;
    return hidden.includes(type);
  }

  const api = {
    REMOTE,
    HYBRID,
    ONSITE,
    UNKNOWN,
    DEFAULTS,
    canonical,
    detectWorkplaceType,
    shouldHide,
  };

  root.LJF = Object.assign(root.LJF || {}, api);

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
