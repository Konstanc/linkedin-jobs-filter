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
  const LABELS = new Map([
    ['remote', REMOTE],

    ['hybrid', HYBRID],

    ['on site', ONSITE],
    ['onsite', ONSITE],
  ]);

  const DEFAULTS = Object.freeze({
    hide: Object.freeze([ONSITE, HYBRID, UNKNOWN]),
    paused: false,
    debug: false,
    defaultEnabled: true,
  });

  const PAREN_SUFFIX = /\(([^)]*)\)\s*$/;
  const LEADING_SEPARATOR = /\s+(?:in|·|\||–|-)\s+/i;

  function canonical(value) {
    if (typeof value !== 'string') return null;

    const key = value
      .trim()
      .toLowerCase()
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ');

    return LABELS.get(key) ?? null;
  }

  function detectWorkplaceType(lines) {
    if (!Array.isArray(lines)) return null;

    for (const raw of lines) {
      if (typeof raw !== 'string') continue;

      const line = raw.trim();
      if (!line) continue;

      // "Berlin, Germany (Remote)"
      const parenthesized = line.match(PAREN_SUFFIX);
      if (parenthesized) {
        const fromParens = canonical(parenthesized[1]);
        if (fromParens) return fromParens;
      }

      // "Remote"
      const direct = canonical(line);
      if (direct) return direct;

      // "Remote in United States", "On-site - Berlin"
      const leading = line.split(LEADING_SEPARATOR)[0];
      if (leading !== line) {
        const fromLeading = canonical(leading);
        if (fromLeading) return fromLeading;
      }

      // "Remote (United States)"
      if (parenthesized) {
        const withoutParens = line.replace(PAREN_SUFFIX, '').trim();
        const fromPrefix = canonical(withoutParens);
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
