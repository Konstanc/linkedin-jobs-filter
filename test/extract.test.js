'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  CARD_SELECTOR,
  jobIdOf,
  hideTargetOf,
  markTargetOf,
  dividerAfter,
} = require('../src/extract.js');

function fakeCard(attributes) {
  return {
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(attributes, name)
        ? attributes[name]
        : null;
    },
    querySelector() {
      return null;
    },
  };
}

class FakeElement {
  constructor(tag, { card = false, hr = false, role = null, children = [] } = {}) {
    this.tagName = tag.toUpperCase();
    this.isCard = card;
    this.isHr = hr;
    this.role = role;
    this.parentElement = null;
    this.nextElementSibling = null;
    this._children = [];
    this.dataset = {};
    this._classes = new Set();
    this.classList = {
      add: (name) => this._classes.add(name),
      remove: (name) => this._classes.delete(name),
      toggle: (name, force) =>
        force ? this._classes.add(name) : this._classes.delete(name),
      contains: (name) => this._classes.has(name),
    };
    children.forEach((child) => this.append(child));
  }

  append(child) {
    child.parentElement = this;
    this._children.push(child);
    this._children.forEach((node, index) => {
      node.nextElementSibling = this._children[index + 1] || null;
    });
    return this;
  }

  get children() {
    return this._children;
  }

  get firstElementChild() {
    return this._children[0] || null;
  }

  matches(selector) {
    if (selector === 'hr') return this.isHr;
    if (selector === CARD_SELECTOR) return this.isCard;
    return false;
  }

  querySelectorAll(selector) {
    const results = [];
    const visit = (node) => {
      for (const child of node._children) {
        if (selector === 'hr' && child.isHr) results.push(child);
        if (selector === CARD_SELECTOR && child.isCard) results.push(child);
        visit(child);
      }
    };
    visit(this);
    return results;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }

  getAttribute(name) {
    return name === 'role' ? this.role : null;
  }
}

function buildLayout() {
  const card = new FakeElement('div', { card: true });
  const displayContents = new FakeElement('div', { children: [card] });
  const borderedBox = new FakeElement('div', { children: [displayContents] });
  const item = new FakeElement('div', { children: [borderedBox] });
  const divider = new FakeElement('hr', { hr: true });
  const nextCard = new FakeElement('div', { card: true });
  const nextDisplay = new FakeElement('div', { children: [nextCard] });
  const nextBox = new FakeElement('div', { children: [nextDisplay] });
  const nextItem = new FakeElement('div', { children: [nextBox] });
  const list = new FakeElement('div', {
    role: 'list',
    children: [item, divider, nextItem],
  });

  return { card, item, borderedBox, divider, list };
}

test('card selector targets the componentkey card root', () => {
  assert.equal(
    CARD_SELECTOR,
    'div[role="button"][componentkey^="job-card-component-ref-"]'
  );
});

test('reads the job id from componentkey', () => {
  const card = fakeCard({ componentkey: 'job-card-component-ref-4497049001' });
  assert.equal(jobIdOf(card), '4497049001');
});

test('returns null when no id is available', () => {
  assert.equal(jobIdOf(fakeCard({})), null);
  assert.equal(jobIdOf(fakeCard({ componentkey: 'something-else' })), null);
  assert.equal(jobIdOf(null), null);
});

test('hides the whole item wrapper, not only the inner card', () => {
  const { card, item } = buildLayout();
  assert.equal(hideTargetOf(card), item);
});

test('marks the bordered card box when revealing a hidden card', () => {
  const { card, borderedBox } = buildLayout();
  assert.equal(markTargetOf(card), borderedBox);
});

test('finds the divider immediately after the item', () => {
  const { card, divider } = buildLayout();
  const target = hideTargetOf(card);
  assert.equal(dividerAfter(target), divider);
});

test('returns no divider when the next sibling is another card', () => {
  const card = new FakeElement('div', { card: true });
  const item = new FakeElement('div', { children: [card] });
  const nextCard = new FakeElement('div', { card: true });
  const nextItem = new FakeElement('div', { children: [nextCard] });
  new FakeElement('div', { role: 'list', children: [item, nextItem] });
  assert.equal(dividerAfter(item), null);
});

test('finds a divider that sits outside a single-child wrapper', () => {
  const card = new FakeElement('div', { card: true });
  const inner = new FakeElement('div', { children: [card] });
  const outer = new FakeElement('div', { children: [inner] });
  const divider = new FakeElement('hr', { hr: true });
  new FakeElement('div', { role: 'list', children: [outer, divider] });
  assert.equal(dividerAfter(inner), divider);
});

test('does not climb out of the list container', () => {
  const card = new FakeElement('div', { card: true });
  const item = new FakeElement('div', { children: [card] });
  const other = new FakeElement('div', { card: true });
  const list = new FakeElement('div', { role: 'list', children: [item, other] });
  const divider = new FakeElement('hr', { hr: true });
  new FakeElement('div', { children: [list, divider] });
  assert.equal(dividerAfter(item), null);
});
