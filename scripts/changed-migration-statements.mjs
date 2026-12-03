// Compare complete forward SQL statements so unchanged historical DDL does
// not block a backfill repair. Preserve quoted semicolons and dollar bodies.
import { readFileSync, writeFileSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export function statements(sql) {
  const result = [];
  let tokens = [], i = 0;
  while (i < sql.length) {
    if (/\s/.test(sql[i])) { i++; continue; }
    if (sql.startsWith('--', i)) {
      const end = sql.indexOf('\n', i);
      i = end < 0 ? sql.length : end + 1;
      continue;
    }
    if (sql.startsWith('/*', i)) {
      let depth = 1;
      i += 2;
      while (depth && i < sql.length) {
        if (sql.startsWith('/*', i)) { depth++; i += 2; }
        else if (sql.startsWith('*/', i)) { depth--; i += 2; }
        else i++;
      }
      if (depth) throw new Error('Unterminated SQL comment');
      continue;
    }
    const start = i;
    const dollar = sql.slice(i).match(/^\$(?:[A-Za-z_][A-Za-z_0-9]*)?\$/);
    if (sql[i] === "'" || sql[i] === '"') {
      const quote = sql[i++];
      let closed = false;
      while (i < sql.length) {
        if (sql[i] === quote) {
          i++;
          if (sql[i] === quote) { i++; continue; }
          closed = true;
          break;
        }
        if (sql[i] === '\\' && quote === "'") i++;
        i++;
      }
      if (!closed) throw new Error('Unterminated SQL string');
    } else if (dollar) {
      const end = sql.indexOf(dollar[0], i + dollar[0].length);
      if (end < 0) throw new Error('Unterminated dollar-quoted SQL');
      i = end + dollar[0].length;
    } else if (sql[i] === ';') {
      if (tokens.length) result.push(tokens.join(' ') + ';');
      tokens = [];
      i++;
      continue;
    } else {
      const word = sql.slice(i).match(/^[A-Za-z_0-9]+/);
      i += word ? word[0].length : 1;
    }
    tokens.push(sql.slice(start, i));
  }
  if (tokens.length) result.push(tokens.join(' '));
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [base, ...files] = process.argv.slice(2);
  if (!base) throw new Error('Usage: changed-migration-statements.mjs BASE FILE...');
  const output = mkdtempSync(path.join(tmpdir(), 'agrisure-migration-gate-'));
  files.forEach((file, index) => {
    if (path.basename(file) !== 'migration.sql' || !existsSync(file)) return;
    const old = spawnSync('git', ['show', `${base}:${file}`], { encoding: 'utf8' });
    const previous = new Set(old.status === 0 ? statements(old.stdout) : []);
    const added = statements(readFileSync(file, 'utf8')).filter(s => !previous.has(s));
    if (added.length) {
      const target = path.join(output, `${index}-${path.basename(path.dirname(file))}.sql`);
      writeFileSync(target, added.join('\n') + '\n');
      console.log(target.replaceAll('\\', '/'));
    }
  });
}
