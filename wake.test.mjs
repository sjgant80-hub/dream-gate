// wake.test.mjs — the wake review: every dreamed memory checked one by one before it is committed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wakeReview, ownerRuling } from './kernel.mjs';

const SRC = [{ id: 'log-1', credibility: 0.9 }];
const mem = (id, s, p, o, extra = {}) => ({ id, s, p, o, sources: SRC, from: [], ...extra });
const KNOWN = [{ s: 'sky', p: 'is', o: 'blue' }];
const review = (dreamed, over = {}) => wakeReview({ dreamed, known: KNOWN, committed: ['c1'], minCredibility: 0.5, ...over });
const kinds = (r, id) => r.pending.find((x) => x.id === id).flags.map((f) => f.kind);
const whyOf = (r, id) => r.pending.find((x) => x.id === id).flags.map((f) => f.why).join(' | ');

test('wakeReview: a clean memory is committed, nothing pending', () => {
  const r = review([mem('a', 'robin', 'isa', 'bird')]);
  assert.equal(r.ok, true);
  assert.deepEqual(r.commit.map((m) => m.id), ['a']);
  assert.deepEqual(r.pending, []);
});

test('wakeReview TRUTH: contradicting a known fact holds the memory, case and spaces aside', () => {
  const r = review([mem('a', ' SKY ', 'Is', ' grey '), mem('b', 'sky', 'is', ' BLUE '), mem('c', 'sky', 'was', 'grey'), mem('d', 'sea', 'is', 'grey')]);
  assert.deepEqual(kinds(r, 'a'), ['truth']);
  assert.equal(whyOf(r, 'a'), 'it says "grey" where the memory already holds "blue"');
  assert.deepEqual(r.commit.map((m) => m.id), ['b', 'c', 'd']);   // agreeing, another predicate, another subject: all fine
  const spaced = review([mem('a', 'sky', 'is', 'grey')], { known: [{ s: ' Sky ', p: ' IS ', o: ' Blue ' }] });
  assert.equal(whyOf(spaced, 'a'), 'it says "grey" where the memory already holds "Blue"');
});

test('wakeReview OPENNESS: no source, or none at the floor, holds the memory', () => {
  const r = review([
    mem('none', 'a', 'b', 'c', { sources: [] }),
    mem('weak', 'a', 'b', 'c', { sources: [{ id: 'x', credibility: 0.49 }] }),
    mem('edge', 'a', 'b', 'c', { sources: [{ id: 'x', credibility: 0.5 }] }),
    mem('mixed', 'a', 'b', 'c', { sources: [{ id: 'x', credibility: 0.1 }, { id: 'y', credibility: 1 }] }),
    mem('junk', 'a', 'b', 'c', { sources: [{ id: 'x' }, null, [0.9], { id: 'y', credibility: '0.9' }, { id: 'z', credibility: 1.01 }] }),
  ]);
  assert.deepEqual(kinds(r, 'none'), ['openness']);
  assert.equal(whyOf(r, 'none'), 'it names no source');
  assert.deepEqual(kinds(r, 'weak'), ['openness']);
  assert.equal(whyOf(r, 'weak'), 'no source reaches the credibility floor of 0.5');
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
});
