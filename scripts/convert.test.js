// Run the CLI with an offline substitute for the anydoc process.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const cli = path.resolve(__dirname, '../skills/doc2md/scripts/convert.js');
const sh = path.resolve(__dirname, '../skills/doc2md/scripts/convert.sh');

function fixture(t) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'doc2md-cli-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  fs.writeFileSync(path.join(cwd, 'npx'), `#!/bin/sh
case "$(cat)" in
  scan) echo "needs OCR" >&2; exit 3 ;;
  bad) echo "broken file" >&2; exit 7 ;;
  *) printf "# Converted\\n" ;;
esac
`, { mode: 0o755 });
  for (const [file, data] of [['scan.pdf', 'scan'], ['ok.csv', 'ok'], ['bad.pdf', 'bad']]) {
    fs.writeFileSync(path.join(cwd, file), data);
  }
  const env = { ...process.env, PATH: cwd + path.delimiter + process.env.PATH };
  function run(args, command = process.execPath, entry = cli) {
    const r = spawnSync(command, [entry, ...args], { cwd, env, encoding: 'utf8' });
    assert.ifError(r.error);
    assert.equal(r.signal, null);
    return r;
  }
  return { run, cwd };
}

test('all OCR skips fail with zero outputs; shell entry point agrees', (t) => {
  const { run, cwd } = fixture(t);
  const r = run(['--json', 'scan.pdf', '-o', 'out']);
  assert.equal(r.status, 1);
  assert.deepEqual(JSON.parse(r.stdout), {
    converted: 0, needsOcr: 1, errors: 0, missing: 0,
    results: [{ status: 'needsOcr', input: 'scan.pdf', message: 'needs OCR' }],
  });
  assert.deepEqual(fs.readdirSync(path.join(cwd, 'out')), []);
  assert.match(r.stderr, /ПРОПУСК/);
  const shell = run(['scan.pdf'], 'bash', sh);
  assert.equal(shell.status, 1);
  assert.match(shell.stdout, /конвертировано 0/);
});

test('a mixed batch keeps default success; strict keeps results but fails', (t) => {
  const { run, cwd } = fixture(t);
  const args = ['--json', 'ok.csv', 'scan.pdf', '-o', 'out'];
  const defaultRun = run(args);
  const strictRun = run([...args, '--strict']);
  assert.equal(defaultRun.status, 0);
  assert.equal(strictRun.status, 1);
  const summary = JSON.parse(defaultRun.stdout);
  assert.deepEqual(JSON.parse(strictRun.stdout), summary);
  assert.equal(summary.converted, 1);
  assert.equal(summary.needsOcr, 1);
  assert.match(defaultRun.stderr, /OK +ok.csv/);
  assert.equal(fs.readFileSync(path.join(cwd, 'out', 'ok.csv.md'), 'utf8'), '# Converted\n');
});

test('a real failure remains an error even when another input succeeds', (t) => {
  const { run } = fixture(t);
  const r = run(['ok.csv', 'bad.pdf', '--json']);
  const summary = JSON.parse(r.stdout);
  assert.equal(r.status, 1);
  assert.equal(summary.converted, 1);
  assert.equal(summary.needsOcr, 0);
  assert.equal(summary.errors, 1);
  assert.equal(summary.results[1].message, 'broken file');
});

test('missing input is reported and strict mode rejects partial coverage', (t) => {
  const { run } = fixture(t);
  const args = ['ok.csv', 'missing.pdf', '--json'];
  assert.equal(run(args).status, 0);
  const r = run([...args, '--strict']);
  assert.equal(r.status, 1);
  const summary = JSON.parse(r.stdout);
  assert.equal(summary.missing, 1);
  assert.ok(summary.results.some((item) => item.status === 'missing' && item.input === 'missing.pdf'));
});

test('all converted in strict mode returns success; missing-only has JSON and fails', (t) => {
  const { run } = fixture(t);
  assert.equal(run(['ok.csv', '--strict', '--json']).status, 0);
  const r = run(['missing.pdf', '--json']);
  assert.equal(r.status, 1);
  assert.equal(JSON.parse(r.stdout).converted, 0);
});

test('output folder creation failure remains a structured error', (t) => {
  const { run } = fixture(t);
  const r = run(['ok.csv', '-o', 'bad.pdf', '--json']);
  assert.equal(r.status, 1);
  const summary = JSON.parse(r.stdout);
  assert.equal(summary.errors, 1);
  assert.equal(summary.results[0].output, 'bad.pdf');
});
