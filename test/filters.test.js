'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  detectWorkplaceType,
  shouldHide,
  DEFAULTS,
} = require('../src/filters.js');

test('detects workplace type in a parenthesized location suffix', () => {
  assert.equal(detectWorkplaceType(['Berlin, Germany (Remote)']), 'remote');
  assert.equal(detectWorkplaceType(['Paris, France (Hybrid)']), 'hybrid');
  assert.equal(detectWorkplaceType(['London, UK (On-site)']), 'onsite');
  assert.equal(detectWorkplaceType(['Vilnius (Hybrid)']), 'hybrid');
  assert.equal(detectWorkplaceType(['Vilnius (Remote)']), 'remote');
  assert.equal(detectWorkplaceType(['Vilnius (On-site)']), 'onsite');
});

test('detects a parenthesized label on its own line', () => {
  assert.equal(detectWorkplaceType(['(Remote)']), 'remote');
  assert.equal(detectWorkplaceType(['(Hybrid)']), 'hybrid');
  assert.equal(detectWorkplaceType(['(On-site)']), 'onsite');
});

test('detects a standalone workplace type line', () => {
  assert.equal(detectWorkplaceType(['Remote']), 'remote');
  assert.equal(detectWorkplaceType(['Hybrid']), 'hybrid');
  assert.equal(detectWorkplaceType(['On-site']), 'onsite');
  assert.equal(detectWorkplaceType(['On site']), 'onsite');
  assert.equal(detectWorkplaceType(['Onsite']), 'onsite');
});

test('detects a leading workplace type before a separator', () => {
  assert.equal(detectWorkplaceType(['Remote in United States']), 'remote');
  assert.equal(detectWorkplaceType(['On-site - Berlin']), 'onsite');
});

test('does not match workplace words inside job titles', () => {
  assert.equal(detectWorkplaceType(['Senior Remote Sensing Engineer']), null);
  assert.equal(detectWorkplaceType(['Hybrid Cloud Architect']), null);
  assert.equal(detectWorkplaceType(['Berlin, Germany']), null);
});

test('returns null when nothing matches', () => {
  assert.equal(detectWorkplaceType([]), null);
  assert.equal(detectWorkplaceType(null), null);
  assert.equal(detectWorkplaceType(['Easy Apply']), null);
});

test('default rules show only explicitly remote jobs', () => {
  assert.equal(shouldHide({ workplaceType: 'remote' }), false);
  assert.equal(shouldHide({ workplaceType: 'onsite' }), true);
  assert.equal(shouldHide({ workplaceType: 'hybrid' }), true);
  assert.equal(shouldHide({ workplaceType: 'unknown' }), true);
});

test('jobs without a detected type are hidden by default', () => {
  assert.equal(shouldHide({ workplaceType: null }), true);
  assert.equal(shouldHide({ workplaceType: '' }), true);
  assert.equal(shouldHide({}), true);
  assert.equal(shouldHide(null), false);
});

test('custom rules replace the default hidden set', () => {
  const rules = { hide: ['remote'], debug: false };
  assert.equal(shouldHide({ workplaceType: 'remote' }, rules), true);
  assert.equal(shouldHide({ workplaceType: 'onsite' }, rules), false);
  assert.equal(shouldHide({ workplaceType: 'unknown' }, rules), false);
});

test('default rules hide on-site, hybrid and unknown', () => {
  assert.deepEqual([...DEFAULTS.hide], ['onsite', 'hybrid', 'unknown']);
  assert.equal(DEFAULTS.paused, false);
  assert.equal(DEFAULTS.debug, false);
  assert.equal(DEFAULTS.defaultEnabled, true);
  assert.equal(Object.isFrozen(DEFAULTS), true);
});
