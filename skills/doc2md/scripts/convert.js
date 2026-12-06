#!/usr/bin/env node
// doc2md — пакетная конвертация документов в Markdown.
// Обёртка над firecrawl/anydoc (npx -y @firecrawl/anydoc).
// Кросс-платформенная версия: работает одинаково на Windows/macOS/Linux,
// нужен только Node.js (тот же, что уже требуется для npx/anydoc).
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const SUPPORTED_EXT = new Set([
  'doc', 'docx', 'docm', 'odt', 'rtf', 'epub', 'pdf',
  'ppt', 'pps', 'pot', 'pptx', 'pptm', 'ppsx', 'ppsm', 'odp',
  'xls', 'xlsx', 'xlsm', 'xlsb', 'ods', 'csv',
]);

function usage(log = console.log) {
  log(`doc2md — конвертирует документы в Markdown перед тем, как их читает агент.

Использование:
  node convert.js <файл-или-папка> [ещё файлы/папки...] [-o ВЫХОДНАЯ_ПАПКА] [--json] [--strict]

  --json    сводка JSON в stdout, построчный статус в stderr
  --strict  ненулевой код при любом пропуске OCR или ненайденном входе

Примеры:
  node convert.js договор.docx
  node convert.js ~/Downloads/акты/ -o ~/Downloads/акты-md/
  node convert.js a.pdf b.xlsx "отчёт за март.pptx"

Без -o каждый файл.md пишется рядом с исходником.
Папка сканируется рекурсивно по поддерживаемым расширениям.`);
}

function walk(dir, out, seen) {
  // Защита от циклов по симлинкам: запоминаем реальные пути каталогов.
  let real;
  try {
    real = fs.realpathSync(dir);
  } catch {
    return;
  }
  if (seen.has(real)) return;
  seen.add(real);

  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    let st;
    try {
      st = fs.statSync(full); // statSync резолвит симлинки — на папки заходим, файлы проверяем по расширению
    } catch {
      continue;
    }
    if (st.isDirectory()) {
      walk(full, out, seen);
    } else if (st.isFile()) {
      const ext = path.extname(e.name).toLowerCase().replace(/^\./, '');
      if (SUPPORTED_EXT.has(ext)) out.push(full);
    }
  }
}

function main() {
  const argv = process.argv.slice(2);
  let outDir = null;
  let json = false;
  let strict = false;
  const args = [];

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-o' || a === '--output') {
      if (!argv[i + 1] || argv[i + 1].startsWith('-')) {
        console.error('doc2md: после -o нужна выходная папка');
        return 2;
      }
      outDir = argv[++i];
    } else if (a === '--json') {
      json = true;
    } else if (a === '--strict') {
      strict = true;
    } else if (a === '-h' || a === '--help') {
      usage();
      return 0;
    } else {
      args.push(a);
    }
  }

  if (args.length === 0) {
    usage(json ? console.error : console.log);
    return 2;
  }

  const log = json ? console.error : console.log;
  const summary = { converted: 0, needsOcr: 0, errors: 0, missing: 0, results: [] };
  function record(status, result) {
    summary[status]++;
    if (json) summary.results.push({ status, ...result });
  }
  function finish() {
    const { converted, needsOcr, errors, missing } = summary;
    log('');
    log(`Готово: конвертировано ${converted}, нужен OCR ${needsOcr}, ошибок ${errors}`);
    if (missing > 0) log(`Не найдено входов: ${missing}`);
    if (needsOcr > 0) {
      log('Пропущенным PDF нужен OCR: сделайте текстовый слой и повторите конвертацию.');
    }
    if (json) console.log(JSON.stringify(summary));
    return errors > 0 || converted === 0 || (strict && (needsOcr > 0 || missing > 0)) ? 1 : 0;
  }

  if (outDir) {
    try {
      fs.mkdirSync(outDir, { recursive: true });
    } catch (error) {
      const message = `не удалось создать выходную папку: ${error.message}`;
      console.error(`ОШИБКА  ${outDir} — ${message}`);
      record('errors', { output: outDir, message });
      return finish();
    }
  }

  const files = [];
  const seen = new Set();
  for (const a of args) {
    let st = null;
    try {
      st = fs.statSync(a);
    } catch (error) {
      if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') {
        console.error(`ОШИБКА  ${a} — ${error.message}`);
        record('errors', { input: a, message: error.message });
        continue;
      }
    }
    if (st && st.isDirectory()) {
      walk(a, files, seen);
    } else if (st && st.isFile()) {
      files.push(a);
    } else {
      console.error(`doc2md: пропускаю, не найден: ${a}`);
      record('missing', { input: a });
    }
  }

  if (files.length === 0) {
    console.error('doc2md: подходящих файлов не найдено');
    return finish();
  }

  const isWin = process.platform === 'win32';
  const outputNames = new Map();
  for (const f of files) {
    const name = `${path.basename(f)}.md`;
    const sources = outputNames.get(name) || new Set();
    sources.add(path.resolve(f));
    outputNames.set(name, sources);
  }

  for (const f of files) {
    // Полное имя файла + .md (не срезаем расширение): "отчёт.csv" и "отчёт.docx"
    // иначе оба лягут в "отчёт.md" и второй перезапишет первый.
    const base = path.basename(f);
    let outputName = `${base}.md`;
    if (outDir && outputNames.get(outputName).size > 1) {
      const suffix = crypto.createHash('sha256').update(path.resolve(f)).digest('hex').slice(0, 12);
      outputName = `${base}.${suffix}.md`;
    }
    const out = outDir ? path.join(outDir, outputName) : path.join(path.dirname(f), outputName);

    // На Windows npx.cmd запускается через cmd.exe. Пользовательский путь
    // никогда не попадает в командную строку: документ передаётся через stdin.
    // Формат указан явно, потому что CSV без имени файла не определяется.
    let input;
    try {
      input = fs.readFileSync(f);
    } catch (error) {
      const message = `не удалось прочитать файл: ${error.message}`;
      console.error(`ОШИБКА  ${f} — ${message}`);
      record('errors', { input: f, message });
      continue;
    }
    const format = path.extname(f).slice(1).toLowerCase();
    if (!SUPPORTED_EXT.has(format)) {
      const message = 'неподдерживаемое расширение';
      console.error(`ОШИБКА  ${f} — ${message}`);
      record('errors', { input: f, message });
      continue;
    }
    const res = spawnSync('npx', ['-y', '@firecrawl/anydoc', '-', '--format', format], {
      shell: isWin,
      input,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });

    const errOutput = (res.stderr || res.error?.message || '').trim();

    if (res.status === 3 && !res.error) {
      console.error(`ПРОПУСК ${f} — ${errOutput}`);
      record('needsOcr', { input: f, message: errOutput });
    } else if (res.status !== 0 || res.error) {
      const message = errOutput || `anydoc завершился с кодом ${res.status}`;
      console.error(`ОШИБКА  ${f} — ${message}`);
      record('errors', { input: f, message });
    } else {
      try {
        fs.writeFileSync(out, res.stdout, { flag: 'w' });
        log(`OK      ${f} -> ${out}`);
        record('converted', { input: f, output: out });
      } catch (error) {
        const message = `не удалось записать результат: ${error.message}`;
        console.error(`ОШИБКА  ${f} — ${message}`);
        record('errors', { input: f, output: out, message });
      }
    }
  }

  return finish();
}

process.exitCode = main();
