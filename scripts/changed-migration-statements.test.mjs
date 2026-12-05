import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statements } from './changed-migration-statements.mjs';

test('comments and layout do not change statements', () => {
  assert.deepEqual(statements('ALTER TABLE x\n ADD COLUMN y INT; -- note'),
    statements('/* outer /* nested */ */ ALTER TABLE x ADD COLUMN y INT;'));
});
test('quoted semicolons remain inside their statement', () => {
  const parsed = statements(`INSERT INTO x VALUES ('a;''b', "a;b", $$body;body$$); DROP TABLE x;`);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[1], 'DROP TABLE x;');
});
test('new destructive DDL remains visible', () => {
  const old = new Set(statements('ALTER TABLE x ADD COLUMN y INT;'));
  assert.deepEqual(statements('ALTER TABLE x ADD COLUMN y INT; ALTER TABLE x DROP COLUMN z;').filter(s => !old.has(s)),
    ['ALTER TABLE x DROP COLUMN z;']);
});
test('unterminated SQL fails closed', () => {
  for (const sql of ["SELECT 'broken", 'DO $body$broken', '/* broken']) {
    assert.throws(() => statements(sql), /Unterminated/);
  }
});
