import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';

const script = fileURLToPath(new URL('./check-admin-test-coverage.sh', import.meta.url));
const bash = process.platform === 'win32' ? join(process.env.ProgramFiles, 'Git/bin/bash.exe') : 'bash';
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'agrisure-admin-policy-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' });
  git('init', '-b', 'main');
  git('config', 'user.name', 'Policy Test');
  git('config', 'user.email', 'policy@example.test');
  git('config', 'commit.gpgsign', 'false');
  git('commit', '--allow-empty', '-m', 'base');
  const base = git('rev-parse', 'HEAD').toString().trim();
  const change = (file) => {
    const path = resolve(dir, file);
    mkdirSync(resolve(path, '..'), { recursive: true });
    writeFileSync(path, '// fixture\n');
    git('add', file);
    git('commit', '-m', 'change');
  };
  const check = (ref = base) => spawnSync(bash, [script.replaceAll('\\', '/'), ref], { cwd: dir, encoding: 'utf8' });
  return { change, check };
}

test('missing base history fails rather than reporting no changes', (t) => {
  const { check } = fixture(t);
  const result = check('missing-base');
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /Base ref missing-base is unavailable/);
});
test('unchanged admin code passes', (t) => {
  assert.equal(fixture(t).check().status, 0);
});
test('admin source changes require regression tests', (t) => {
  const { change, check } = fixture(t);
  change('backend/src/routes/admin.ts');
  const result = check();
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stdout, /POLICY VIOLATION/);
});
test('admin source changes with tests pass', (t) => {
  const { change, check } = fixture(t);
  change('backend/src/routes/admin.ts');
  change('backend/src/__tests__/admin.test.ts');
  const result = check();
  assert.equal(result.status, 0, result.stderr);
});
