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

test('detects localized workplace labels', () => {
  assert.equal(detectWorkplaceType(['Berlin, Deutschland (Vor Ort)']), 'onsite');
  assert.equal(detectWorkplaceType(['Berlin, Deutschland (Homeoffice)']), 'remote');
  assert.equal(detectWorkplaceType(['Berlin, Deutschland (Hybrid)']), 'hybrid');

  assert.equal(detectWorkplaceType(['Paris, France (Sur site)']), 'onsite');
  assert.equal(detectWorkplaceType(['Paris, France (Télétravail)']), 'remote');
  assert.equal(detectWorkplaceType(['Paris, France (Hybride)']), 'hybrid');

  assert.equal(detectWorkplaceType(['Madrid (Presencial)']), 'onsite');
  assert.equal(detectWorkplaceType(['Madrid (Híbrido)']), 'hybrid');
  assert.equal(detectWorkplaceType(['Madrid (En remoto)']), 'remote');

  assert.equal(detectWorkplaceType(['Roma (In sede)']), 'onsite');
  assert.equal(detectWorkplaceType(['Roma (Ibrido)']), 'hybrid');
  assert.equal(detectWorkplaceType(['Roma (Da remoto)']), 'remote');

  assert.equal(detectWorkplaceType(['Lisboa (Presencial)']), 'onsite');
  assert.equal(detectWorkplaceType(['Lisboa (Híbrido)']), 'hybrid');
  assert.equal(detectWorkplaceType(['Lisboa (Teletrabalho)']), 'remote');

  assert.equal(detectWorkplaceType(['Amsterdam (Op locatie)']), 'onsite');
  assert.equal(detectWorkplaceType(['Amsterdam (Hybride)']), 'hybrid');
  assert.equal(detectWorkplaceType(['Amsterdam (Op afstand)']), 'remote');

  assert.equal(detectWorkplaceType(['Warszawa (Stacjonarna)']), 'onsite');
  assert.equal(detectWorkplaceType(['Warszawa (Hybrydowa)']), 'hybrid');
  assert.equal(detectWorkplaceType(['Warszawa (Praca zdalna)']), 'remote');
});

test('matches localized labels without accents and as standalone lines', () => {
  assert.equal(detectWorkplaceType(['Munich (Prasenz)']), 'onsite');
  assert.equal(detectWorkplaceType(['Paris (Teletravail)']), 'remote');
  assert.equal(detectWorkplaceType(['Paris (A distance)']), 'remote');
  assert.equal(detectWorkplaceType(['Madrid (Hibrido)']), 'hybrid');
  assert.equal(detectWorkplaceType(['Sur site']), 'onsite');
  assert.equal(detectWorkplaceType(['Homeoffice']), 'remote');
  assert.equal(detectWorkplaceType(['Im Büro']), 'onsite');
  assert.equal(detectWorkplaceType(['Hybrydowo']), 'hybrid');
  assert.equal(detectWorkplaceType(['Télétravail - Paris']), 'remote');
});

test('supports custom workplace labels and lets them override built-ins', () => {
  const custom = {
    remote: ['Au bureau', 'Télétravail spécial'],
    hybrid: ['Mixte'],
    onsite: ['Chez nous', 'Sur place'],
  };

  assert.equal(detectWorkplaceType(['Paris (Au bureau)'], custom), 'remote');
  assert.equal(detectWorkplaceType(['Paris (Teletravail special)'], custom), 'remote');
  assert.equal(detectWorkplaceType(['Paris (Mixte)'], custom), 'hybrid');
  assert.equal(detectWorkplaceType(['Paris (Chez nous)'], custom), 'onsite');
  assert.equal(detectWorkplaceType(['Chez nous'], custom), 'onsite');
  assert.equal(detectWorkplaceType(['Paris (Remote)'], custom), 'remote');
  assert.equal(
    detectWorkplaceType(['Paris (Remote)'], { ...custom, onsite: ['Remote'] }),
    'onsite'
  );
});

test('does not match workplace words inside job titles', () => {
  assert.equal(detectWorkplaceType(['Senior Remote Sensing Engineer']), null);
  assert.equal(detectWorkplaceType(['Hybrid Cloud Architect']), null);
  assert.equal(detectWorkplaceType(['Consultant Télétravail']), null);
  assert.equal(detectWorkplaceType(['Presencial Sales Manager']), null);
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
  assert.deepEqual(DEFAULTS.customLabels, {
    remote: [],
    hybrid: [],
    onsite: [],
  });
  assert.equal(Object.isFrozen(DEFAULTS), true);
});
