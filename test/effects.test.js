// Self-check for the effect definitions and the deterministic helpers.
const assert = require('assert');
const E = require('../src/effects.js');

const ids = new Set();
for (const d of E.DEFS) {
  assert(!ids.has(d.id), `duplicate id ${d.id}`); ids.add(d.id);
  assert(['overlay', 'screen'].includes(d.kind), `${d.id}: kind`);
  const o = E.defaults(d.id);
  for (const opt of d.options) {
    const v = o[opt.key];
    if (opt.type === 'range') assert(v >= opt.min && v <= opt.max, `${d.id}.${opt.key} default out of range`);
    if (opt.type === 'choice' || opt.type === 'select') assert(opt.choices.some(([c]) => c === v), `${d.id}.${opt.key} default not a choice`);
    if (opt.type === 'seed') assert(Number.isInteger(v) && v >= 0, `${d.id} seed`);
  }
}

const a = E.rng(42), b = E.rng(42);
for (let i = 0; i < 100; i++) { const x = a(); assert.strictEqual(x, b()); assert(x >= 0 && x < 1); }

const m = E.qrMatrix();
assert.strictEqual(m.length, 25);
for (const [ox, oy] of [[0, 0], [18, 0], [0, 18]]) {
  assert.strictEqual(m[oy][ox], 1); assert.strictEqual(m[oy + 1][ox + 1], 0); assert.strictEqual(m[oy + 3][ox + 3], 1);
}
assert.deepStrictEqual(E.qrMatrix(), m, 'qr deterministic');
assert(m.every((r) => r.length === 25), 'qr square');
console.log(`ok: ${E.DEFS.length} effects`);
