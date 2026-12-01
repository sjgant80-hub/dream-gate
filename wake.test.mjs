// wake.test.mjs — the wake review: every dreamed memory checked one by one before it is committed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wakeReview, ownerRuling } from './kernel.mjs';

const SRC = [{ id: 'log-1', credibility: 0.9 }];
const mem = (id, s, p, o, extra = {}) => ({ id, s, p, o, sources: SRC, from: [], ...extra });
const KNOWN = [{ s: 'sky', p: 'is', o: 'blue' }];
// 'is' and 'was' are the single-valued links in these tests; a truth contradiction fires only for those.
const review = (dreamed, over = {}) => wakeReview({ dreamed, known: KNOWN, committed: ['c1'], minCredibility: 0.5, singleValued: ['is', 'was', 'colour'], ...over });
const kinds = (r, id) => r.pending.find((x) => x.id === id).flags.map((f) => f.kind);
const whyOf = (r, id) => r.pending.find((x) => x.id === id).flags.map((f) => f.why).join(' | ');

test('wakeReview: a clean memory is committed, nothing pending', () => {
  const r = review([mem('a', 'robin', 'isa', 'bird')]);
  assert.equal(r.ok, true);
  assert.deepEqual(r.commit.map((m) => m.id), ['a']);
  assert.deepEqual(r.pending, []);
});

test('wakeReview TRUTH: contradicting a known SINGLE-valued fact holds the memory, case and spaces aside', () => {
  const r = review([mem('a', ' SKY ', 'Is', ' grey '), mem('b', 'sky', 'is', ' BLUE '), mem('c', 'sky', 'likes', 'grey'), mem('d', 'sea', 'is', 'grey')]);
  assert.deepEqual(kinds(r, 'a'), ['truth']);
  assert.equal(whyOf(r, 'a'), 'it says "grey" where the memory already holds "blue" (a one-value link)');
  assert.deepEqual(r.commit.map((m) => m.id), ['b', 'c', 'd']);   // agreeing, a non-single-valued link, another subject: all fine
  const spaced = review([mem('a', 'sky', 'is', 'grey')], { known: [{ s: ' Sky ', p: ' IS ', o: ' Blue ' }] });
  assert.equal(whyOf(spaced, 'a'), 'it says "grey" where the memory already holds "Blue" (a one-value link)');
});

test('wakeReview TRUTH: a MANY-valued link is never a contradiction, and a value already known is not either', () => {
  // isa is NOT single-valued: a robin is a bird AND an animal. "robin isa animal" against known "robin isa bird" is fine.
  const many = review([mem('a', 'robin', 'isa', 'animal')], { known: [{ s: 'robin', p: 'isa', o: 'bird' }] });
  assert.deepEqual(many.commit.map((m) => m.id), ['a']);
  assert.deepEqual(many.pending, []);
  // even for a single-valued link, if the night's value is ITSELF in the known set, it agrees — no flag, though another value is also known
  const both = review([mem('a', 'sky', 'is', 'blue')], { known: [{ s: 'sky', p: 'is', o: 'blue' }, { s: 'sky', p: 'is', o: 'grey' }] });
  assert.deepEqual(both.commit.map((m) => m.id), ['a']);
  // with no singleValued declared, the truth check never fires (nothing is assumed single-valued)
  const none = wakeReview({ dreamed: [mem('a', 'sky', 'is', 'grey')], known: KNOWN, committed: ['c1'], minCredibility: 0.5 });
  assert.deepEqual(none.commit.map((m) => m.id), ['a']);
  assert.match(wakeReview({ dreamed: [], known: [], committed: [], minCredibility: 0.5, singleValued: 'x' }).why, /singleValued/);
});

test('wakeReview TRUTH: a night that contradicts ITSELF on a single-valued link holds both memories', () => {
  const r = review([mem('a', 'sea', 'is', 'grey'), mem('b', 'sea', 'is', 'green'), mem('c', 'sea', 'is', 'grey')]);
  assert.deepEqual(kinds(r, 'a'), ['truth']);
  assert.deepEqual(kinds(r, 'b'), ['truth']);
  assert.deepEqual(kinds(r, 'c'), ['truth']);          // all three held: the night can't be trusted to pick
  assert.match(whyOf(r, 'a'), /the same night says more than one value for "sea is".*(grey|green)/);
  assert.deepEqual(r.commit, []);
  // a many-valued link saying two things in one night is fine
  const ok = review([mem('a', 'sea', 'has', 'fish'), mem('b', 'sea', 'has', 'salt')]);
  assert.deepEqual(ok.commit.map((m) => m.id), ['a', 'b']);
});

test('wakeReview OPENNESS: no source, or none at the floor, holds the memory', () => {
  const r = review([
    mem('none', 'a', 'b', 'c', { sources: [] }),
    mem('weak', 'a', 'b', 'c', { sources: [{ id: 'x', credibility: 0.49 }] }),
    mem('edge', 'a', 'b', 'c', { sources: [{ id: 'x', credibility: 0.5 }] }),
    mem('mixed', 'a', 'b', 'c', { sources: [{ id: 'x', credibility: 0.1 }, { id: 'y', credibility: 1 }] }),
    mem('noname', 'a', 'b', 'c', { sources: [{ credibility: 0.9 }] }),   // a score with no name is not a source
    mem('junk', 'a', 'b', 'c', { sources: [{ id: 'x' }, null, [0.9], { id: 'y', credibility: '0.9' }, { id: 'z', credibility: 1.01 }] }),
  ]);
  assert.deepEqual(kinds(r, 'none'), ['openness']);
  assert.equal(whyOf(r, 'none'), 'it names no source');
  assert.deepEqual(kinds(r, 'weak'), ['openness']);
  assert.equal(whyOf(r, 'weak'), 'no named source reaches the credibility floor of 0.5');
  assert.deepEqual(kinds(r, 'noname'), ['openness']);      // ⚑ a source must name itself, not just carry a score
  assert.deepEqual(kinds(r, 'junk'), ['openness']);        // no number, not an object, a list, a number as text, above 1: none counts
  assert.deepEqual(r.commit.map((m) => m.id), ['edge', 'mixed']);   // exactly at the floor counts; one good source is enough
});

test('wakeReview ACCOUNTABILITY: a derived memory must trace back to committed knowledge', () => {
  const r = review([
    mem('ok', 'a', 'b', 'c', { from: ['c1'] }),
    mem('chain', 'a', 'b', 'c', { from: ['ok', 'c1'] }),
    mem('orphan', 'a', 'b', 'c', { from: ['c1', 'nowhere'] }),
  ]);
  assert.deepEqual(r.commit.map((m) => m.id), ['ok', 'chain']);
  assert.deepEqual(kinds(r, 'orphan'), ['accountability']);
  assert.equal(whyOf(r, 'orphan'), 'it rests on "nowhere", which is neither committed nor part of this night');
});

test('wakeReview: a memory resting on a pending one is pending too, down the whole chain, whatever the order', () => {
  const r = review([
    mem('grandchild', 'a', 'b', 'c', { from: ['child'] }),
    mem('child', 'a', 'b', 'c', { from: ['bad'] }),
    mem('bad', 'sky', 'is', 'grey'),
    mem('late', 'a', 'b', 'c', { from: ['later'] }),
    mem('later', 'a', 'b', 'c', { from: ['c1'] }),
  ]);
  assert.deepEqual(r.commit.map((m) => m.id), ['late', 'later']);   // a parent listed after its child still grounds it
  assert.deepEqual(kinds(r, 'bad'), ['truth']);
  assert.deepEqual(kinds(r, 'child'), ['accountability']);
  assert.equal(whyOf(r, 'child'), 'it rests on "bad", which is held pending');
  assert.equal(whyOf(r, 'grandchild'), 'it rests on "child", which does not trace back to committed knowledge');
  assert.deepEqual(r.pending.map((x) => x.id), ['grandchild', 'child', 'bad']);   // the night's order is kept
});

test('wakeReview: a ring of memories that rest only on each other is never committed; nor is one resting on itself', () => {
  const r = review([mem('a', 'x', 'y', 'z', { from: ['b'] }), mem('b', 'x', 'y', 'z', { from: ['a'] }), mem('self', 'x', 'y', 'z', { from: ['self'] })]);
  assert.deepEqual(r.commit, []);
  assert.deepEqual(r.pending.map((x) => x.flags.map((f) => f.kind)), [['accountability'], ['accountability'], ['accountability']]);
  assert.equal(whyOf(r, 'self'), 'it rests on "self", which does not trace back to committed knowledge');
});

test('wakeReview: one memory can carry all three flags, in a fixed order', () => {
  const r = review([mem('a', 'sky', 'is', 'green', { sources: [], from: ['ghost'] })]);
  assert.deepEqual(kinds(r, 'a'), ['truth', 'openness', 'accountability']);
});

test('wakeReview: a parent already committed counts even when the same id is dreamed and flagged tonight', () => {
  const r = review([mem('kid', 'a', 'b', 'c', { from: ['c1'] }), mem('c1', 'sky', 'is', 'grey')]);
  assert.deepEqual(r.commit.map((m) => m.id), ['kid']);
});

test('wakeReview ACCOUNTABILITY: a parent that is not an id IN WORDS is never grounded (undefined, a number, a symbol)', () => {
  // ⚑ the hole: from:[undefined] was read as "nothing loose" and the memory kept. It must be flagged.
  const r = review([mem('a', 'x', 'y', 'z', { from: [undefined] }), mem('num', 'x', 'y', 'z', { from: [7] }), mem('kid', 'x', 'y', 'z', { from: ['a'] })]);
  assert.deepEqual(r.commit, []);
  assert.deepEqual(kinds(r, 'a'), ['accountability']);
  assert.equal(whyOf(r, 'a'), 'it rests on an entry that is not an id in words');
  assert.deepEqual(kinds(r, 'num'), ['accountability']);     // a number is not an id in words
  assert.deepEqual(kinds(r, 'kid'), ['accountability']);     // and its child is pending too
  // a sparse array hole: f[1] set, f[0] a hole (undefined) — still ungrounded
  const f = []; f[1] = 'c1';
  assert.deepEqual(review([mem('s', 'x', 'y', 'z', { from: f })]).pending.map((p) => p.id), ['s']);
  // a committed id that is a number does NOT ground a numeric parent (ids are words)
  assert.deepEqual(review([mem('a', 'x', 'y', 'z', { from: [7] })], { committed: [7] }).pending.map((p) => p.id), ['a']);
});

test('wakeReview: never throws on hostile input — a bad field is a refusal or a flag, never a crash', () => {
  const run = (over) => { try { return review([mem('a', 'x', 'y', 'z', over)]); } catch (e) { return { threw: String(e && e.message) }; } };
  // a parent whose toString throws, a symbol, a null-prototype object: each is "not an id in words" → accountability, no throw
  assert.deepEqual(run({ from: [{ toString() { throw new Error('boom'); } }] }).pending.map((p) => p.id), ['a']);
  assert.deepEqual(run({ from: [Symbol('s')] }).pending.map((p) => p.id), ['a']);
  assert.deepEqual(run({ from: [Object.create(null)] }).pending.map((p) => p.id), ['a']);
  // a source that is a throwing getter object does not crash the openness check
  const g = {}; Object.defineProperty(g, 'id', { get() { throw new Error('boom'); } });
  assert.deepEqual(run({ sources: [g] }).pending.map((p) => p.id), ['a']);
  // a dreamed memory whose own id getter throws is refused cleanly, not thrown
  let out; try { out = wakeReview({ dreamed: [{ get id() { throw new Error('boom'); }, s: 'a', p: 'b', o: 'c', sources: [], from: [] }], known: [], committed: [], minCredibility: 0.5 }); } catch (e) { out = { threw: e.message }; }
  assert.equal(out.ok, false);
  assert.match(out.why, /each dreamed memory/);
});

test('wakeReview: refuses malformed input, naming why', () => {
  const good = { dreamed: [], known: [], committed: [], minCredibility: 0.5 };
  assert.deepEqual(wakeReview(good), { ok: true, commit: [], pending: [] });
  assert.match(wakeReview(null).why, /reads \{ dreamed/);
  assert.match(wakeReview([]).why, /reads \{ dreamed/);
  assert.match(wakeReview({ ...good, dreamed: 'x' }).why, /dreamed must be/);
  assert.match(wakeReview({ ...good, known: 'x' }).why, /known must be/);
  assert.match(wakeReview({ ...good, committed: 'x' }).why, /committed must be/);
  for (const bad of ['0.5', NaN, -0.01, 1.01, undefined]) assert.match(wakeReview({ ...good, minCredibility: bad }).why, /minCredibility/);
  assert.equal(wakeReview({ ...good, minCredibility: 0 }).ok, true);
  assert.equal(wakeReview({ ...good, minCredibility: 1 }).ok, true);
  for (const k of [null, { s: 'a', p: 'b' }, { s: 'a', p: 'b', o: ' ' }, { s: 1, p: 'b', o: 'c' }, { s: 'a', p: '', o: 'c' }, { s: ' ', p: 'b', o: 'c' }]) assert.match(wakeReview({ ...good, known: [k] }).why, /each known fact/);
  for (const m of [null, { id: 'a', s: 'a', p: 'b' }, mem('', 'a', 'b', 'c'), mem('a', ' ', 'b', 'c'), mem('a', 'a', 5, 'c'), mem('a', 'a', 'b', ''), mem(7, 'a', 'b', 'c')]) assert.match(wakeReview({ ...good, dreamed: [m] }).why, /each dreamed memory/);
  assert.match(wakeReview({ ...good, dreamed: [mem('a', 'a', 'b', 'c', { sources: 'x' })] }).why, /memory a needs sources and from/);
  assert.match(wakeReview({ ...good, dreamed: [mem('a', 'a', 'b', 'c', { from: null })] }).why, /memory a needs sources and from/);
  assert.match(wakeReview({ ...good, dreamed: [mem('a', 'a', 'b', 'c'), mem('a', 'd', 'e', 'f')] }).why, /share the id a/);
});

test('ownerRuling: only the owner releases a pending memory, with a reason', () => {
  const entry = review([mem('a', 'sky', 'is', 'grey', { sources: [] })]).pending[0];
  const r = ownerRuling(entry, { decision: 'commit', reason: '  it was overcast all week  ' });
  assert.deepEqual(r, { ok: true, line: { id: 'a', decision: 'commit', reason: 'it was overcast all week', flags: ['truth', 'openness'], by: 'owner' } });
  assert.equal(ownerRuling(entry, { decision: 'reject', reason: '0123456789' }).line.decision, 'reject');
  assert.match(ownerRuling(entry, { decision: 'reject', reason: '012345678' }).why, /needs the reason/);
  assert.match(ownerRuling(entry, { decision: 'reject', reason: '   012345678   ' }).why, /needs the reason/);
  assert.match(ownerRuling(entry, { decision: 'reject', reason: 1234567890123 }).why, /needs the reason/);
  assert.match(ownerRuling(entry, { decision: 'maybe', reason: 'a long enough reason' }).why, /commit or reject/);
  assert.match(ownerRuling(entry, null).why, /\{ decision, reason \}/);
  for (const e of [null, { id: 'a', flags: [] }, { id: 'a' }, { id: '', flags: [{ kind: 'truth' }] }, { id: 7, flags: [{ kind: 'truth' }] }, { id: 'a', flags: 'x' }]) assert.match(ownerRuling(e, { decision: 'commit', reason: 'a long enough reason' }).why, /only a pending memory/);
  // ⚑ a malformed flag is not a pending memory: no throw on flags:[null], no fabricated flags:[null] for [{}] or ["truth"]
  const good = { decision: 'commit', reason: 'a long enough reason' };
  let threw = false; try { ownerRuling({ id: 'a', flags: [null] }, good); } catch { threw = true; }
  assert.equal(threw, false);
  assert.match(ownerRuling({ id: 'a', flags: [null] }, good).why, /every flag must be/);
  assert.match(ownerRuling({ id: 'a', flags: [{}] }, good).why, /every flag must be/);         // {} has no kind
  assert.match(ownerRuling({ id: 'a', flags: ['truth'] }, good).why, /every flag must be/);     // a bare string is not a flag
  assert.equal(ownerRuling({ id: 'a', flags: [{ kind: 'truth', why: 'x' }, { kind: 'openness' }] }, good).line.flags.join(','), 'truth,openness');
});

import { scoreProbes, dreamGate, gateNight } from './kernel.mjs';
test('every export never throws on hostile input — a Proxy, a throwing getter, an un-stringifiable value', () => {
  const boom = () => { throw new Error('boom'); };
  const toxic = (k) => Object.defineProperty({}, k, { get: boom, enumerable: true });
  const prox = new Proxy({}, { get: boom, has: boom, ownKeys: boom, getOwnPropertyDescriptor: boom });
  const hostile = [prox, toxic('id'), toxic('s'), toxic('dreamed'), toxic('kind'), toxic('decision'), toxic('credibility'), toxic('from'), Object.create(null), Symbol('s'), 1n];
  const callOk = (label, fn) => { let r; try { r = fn(); } catch (e) { assert.fail(label + ' THREW: ' + e.message); } assert.equal(typeof r === 'object' && r !== null && typeof r.ok === 'boolean', true, label + ' gave no { ok }'); };
  for (const h of hostile) {
    callOk('wakeReview', () => wakeReview(h));
    callOk('wakeReview dreamed:[h]', () => wakeReview({ dreamed: [h], known: [], committed: [], minCredibility: 0.5 }));
    callOk('wakeReview known:[h]', () => wakeReview({ dreamed: [], known: [h], committed: [], minCredibility: 0.5 }));
    callOk('ownerRuling(h,..)', () => ownerRuling(h, { decision: 'commit', reason: 'a long enough reason' }));
    callOk('ownerRuling(ok,h)', () => ownerRuling({ id: 'a', flags: [{ kind: 'truth' }] }, h));
    callOk('scoreProbes', () => scoreProbes(h, [h]));
    callOk('dreamGate', () => dreamGate(h));
    callOk('gateNight', () => gateNight(h, h, [h], [h], 1));
  }
});
