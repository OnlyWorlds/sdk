/**
 * Who a message is from, in words: senderStatus's reason and authorRow, senderLine and senderSentence on every case of
 * test/fixtures/sender-line.cases.json, the same bytes as the Python package's copy (both suites hold its sha256), the
 * answers written by hand. Runs against the compiled public bundle (dist).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { senderStatus, senderLine, senderSentence } from '../dist/index.js';

const bytes = readFileSync(new URL('./fixtures/sender-line.cases.json', import.meta.url));
const { names, members, cases } = JSON.parse(bytes.toString('utf8'));
const membersOf = (c) => ('members' in c ? c.members : members);

test('the cases file is the pinned bytes, the ones the Python package runs', () => {
  assert.equal(createHash('sha256').update(bytes).digest('hex'), '76d146e8e899751c41594e572f9c34f8e6366ffd73676771e7b4fb11b2f3713c');
  assert.equal(cases.length, 59);
});

for (const c of cases) {
  test(`the sender: ${c.name}`, () => {
    const s = senderStatus(c.message, membersOf(c));
    assert.deepEqual({ status: s.status, claimed: s.claimed, written_by: s.writtenBy, reason: s.reason, author_row: s.authorRow }, c.sender);
    const line = senderLine(c.message, membersOf(c));
    assert.deepEqual(line, c.line);
    assert.equal(senderSentence(line, id => names[id]), c.sentence);
  });
}

test('the cases hold every status, reason, kind of row and kind of piece', () => {
  const seen = (of) => [...new Set(cases.flatMap(of))].sort();
  assert.deepEqual(seen(c => [c.sender.status]), ['mismatch', 'unseen', 'unverifiable', 'verified']);
  assert.deepEqual(seen(c => [String(c.sender.reason)]), ['author_not_listed', 'character_not_shown', 'no_created_by', 'no_members_list', 'null']);
  assert.deepEqual(seen(c => (c.sender.author_row ? [String(c.sender.author_row.kind)] : [])), ['agent', 'null', 'owner', 'person', 'player']);
  assert.deepEqual(seen(c => c.line.map(p => p.kind)), ['character', 'seat', 'text']);
});

test('with no name known, no line shows an id, and none says that a seat has no Character', () => {
  for (const c of cases) {
    for (const nameOf of [() => undefined, () => null, () => '', id => id]) {
      const said = senderSentence(senderLine(c.message, membersOf(c)), nameOf);
      assert.doesNotMatch(said, /c-|undefined|null|no character/i, c.name);
    }
  }
});

test('a list of rows that are undefined, and a hand that is undefined, are read as absent', () => {
  // Only JavaScript has the value: the Python package has no such case.
  assert.equal(senderStatus({ narrator: 'a', created_by: undefined }, []).reason, 'no_created_by');
  assert.equal(senderStatus({ narrator: 'a', created_by: 'm' }, undefined).reason, 'no_members_list');
  assert.equal(senderStatus({ narrator: 'a', created_by: 'm' }, [undefined]).reason, 'author_not_listed');
});
