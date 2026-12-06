# doc2md: конвертировать Word, Excel, PowerPoint, PDF, EPUB в чистый Markdown для Claude Code, Cursor, Codex и других AI-агентов

> Скилл для AI-агентов. Прогоняет пачку разноформатных документов через один конвертер и отдаёт агенту чистый GitHub-Flavored Markdown — вместо десятка формат-специфичных ридеров на лету. Один файл, список путей или целая папка (рекурсивно). Обёртка над [firecrawl/anydoc](https://github.com/firecrawl/anydoc).

> [English version](README.en.md)

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Версия](https://img.shields.io/badge/версия-1.3.0-blueviolet)](CHANGELOG.md)
[![Форматов](https://img.shields.io/badge/%D1%84%D0%BE%D1%80%D0%BC%D0%B0%D1%82%D0%BE%D0%B2-10-1F6F5C)](#зачем-это-нужно)
[![Звёзды](https://img.shields.io/github/stars/ilyautov/doc2md?style=social)](https://github.com/ilyautov/doc2md/stargazers)

**Быстрый старт**, одна команда для любого агента:

```bash
npx skills add ilyautov/doc2md
```

<p align="center">
  <img src="assets/social-preview.png" alt="doc2md: Word, Excel, PowerPoint, PDF, EPUB → чистый Markdown до чтения агентом. Один файл, список или папка" width="720">
</p>

> **Было:** агент открывает 15 договоров `.docx` — 15 вызовов docx-ридера, 15 разных дампов, тонна токенов на построчное чтение.
> **Стало:** `node convert.js ~/договоры/` — 15 чистых `.md`, единый формат, сводка `OK / ПРОПУСК / ОШИБКА`, дальше агент ищет по ним grep-ом.

## Зачем это нужно

AI-агент обычно читает `.docx`, `.xlsx`, `.pptx`, `.pdf` каждый своим отдельным ридером. На пачке из 10-20 файлов это десятки лишних вызовов инструментов и разный формат вывода под каждый тип. doc2md прогоняет всё через один конвертер, и на выходе всегда чистый GitHub-Flavored Markdown, независимо от того, что было на входе.

Это **не** замена штатным скиллам `docx`/`pdf`/`xlsx`/`pptx` для точечной работы с одним файлом (правки, форматирование, извлечение изображений — там нужны они). doc2md — для случая «прочитать содержимое пачки документов и дальше с ней работать», особенно когда документов много и формат смешанный: договоры, акты, презентации, выгрузки.

Кому это регулярно нужно: бухгалтерия, HR, юристы на due diligence — у всех периодически скапливаются пачки документов, которые надо превратить в текст для дальнейшей работы, в том числе чтобы скормить той же нейросети.

## Что внутри

```
doc2md/
├── skills/doc2md/
│   ├── SKILL.md          — сам скилл (описание + инструкция для агента)
│   └── scripts/
│       ├── convert.js    — пакетный конвертер, кросс-платформенный (Windows/macOS/Linux) — основной
│       └── convert.sh    — совместимый bash-вход, вызывает convert.js
├── commands/convert.md   — слэш-команда /convert
├── .claude-plugin/       — манифесты для Claude Code + marketplace
├── .codex-plugin/        — манифест для Codex CLI
├── .cursor-plugin/       — манифест для Cursor
├── gemini-extension.json — манифест для Gemini CLI
└── assets/               — иконки и соц-превью
```

## Установка

### 1. Claude Code / Cowork / API (локальные агенты)

Через marketplace плагина:

```
/plugin marketplace add ilyautov/doc2md
/plugin install doc2md@ilyautov-plugins
```

Или скопировать папку `skills/doc2md/` целиком в свою директорию скиллов (например `~/.claude/skills/doc2md/`). В Cowork — загрузить как кастомный скилл.

### 2. Через skills.sh CLI

```bash
npx skills add ilyautov/doc2md
```

### 3. Codex CLI (OpenAI)

Манифест в `.codex-plugin/plugin.json`, пакет скилла — `skills/`. Подключается как расширение Codex; `.codexignore` отсекает дев-обвязку.

### 4. Cursor

Манифест в `.cursor-plugin/plugin.json` — автоактивация на запросах конвертации документов.

### 5. Gemini CLI

Манифест `gemini-extension.json` в корне.

### 6. Другие агенты (общий стандарт SKILL.md)

Любой агент, понимающий формат `SKILL.md`, подхватит `skills/doc2md/SKILL.md` напрямую.

> Единственная зависимость рантайма — **Node.js 18+** (он и так нужен для `npx`). Конвертер `@firecrawl/anydoc` скачивается автоматически при первом запуске; для offline можно поставить заранее: `npm install -g @firecrawl/anydoc`.

## Использование

Основной, кросс-платформенный вариант (Windows/macOS/Linux):

```bash
node skills/doc2md/scripts/convert.js договор.docx
node skills/doc2md/scripts/convert.js ~/Downloads/акты/ -o ~/Downloads/акты-md/
node skills/doc2md/scripts/convert.js a.pdf b.xlsx "отчёт за март.pptx"
```

На Unix (macOS/Linux/WSL/Git Bash) можно вызвать тот же конвертер через bash:

```bash
bash skills/doc2md/scripts/convert.sh договор.docx
```

Без `-o` каждый файл `<имя>.<расширение>.md` пишется рядом с исходником — расширение сохраняется в имени намеренно. С `-o папка/` все результаты собираются в одном месте; тёзки из разных подпапок получают суффикс пути, чтобы не перезаписать друг друга.

Для автоматизации добавьте `--json`: в stdout будет только JSON-сводка
`{ converted, needsOcr, errors, missing, results }`, а сообщения уйдут в stderr.
В `results` у каждого элемента есть `status` (одно из четырёх имён счётчиков)
и путь `input` или `output`. Для успешного файла есть оба пути.

Код `0` означает, что создан хотя бы один результат и не было ошибок.
Если ничего не конвертировано или возникла ошибка, код — `1`.
При `--strict` даже частичный OCR-пропуск или ненайденный вход также дают
`1`; уже записанные результаты сохраняются. Ошибка аргументов даёт `2`.

Триггеры для агента: «сконвертируй эти файлы», «разбери пачку документов», «не могу прочитать этот файл», «переведи в markdown», «подготовь документы для агента».

## Поддерживаемые форматы

| Группа | Расширения |
|---|---|
| Word | `.doc` `.docx` `.docm` |
| PowerPoint | `.ppt` `.pps` `.pot` `.pptx` `.pptm` `.ppsx` `.ppsm` |
| Excel | `.xls` `.xlsx` `.xlsm` `.xlsb` |
| OpenDocument | `.odt` `.ods` `.odp` |
| Прочее | `.rtf` `.epub` `.csv` `.pdf` |

В локальном режиме сканы и PDF-картинки без текстового слоя попадают в «ПРОПУСК», остальные файлы продолжают обрабатываться. Для них нужен отдельный OCR-проход перед конвертацией (например, скилл `pdf`, шаг «сделать PDF searchable»). У anydoc 0.2.4 есть отдельный `--ocr hosted`, который отправляет весь документ в Firecrawl Parse; doc2md этот режим не включает.

## Что скрипт делает, а что нет

- Конвертирует файл(ы), печатает построчный статус и итоговую сводку: сколько `OK`, сколько `ПРОПУСК`, сколько `ОШИБКА`.
- **`OK`** — anydoc вернул код `0` и результат записан. **`ПРОПУСК`** — код `3`: PDF нужны OCR-страницы. **`ОШИБКА`** — прочий сбой чтения, конвертации, записи или вызова; пакет завершится с ненулевым кодом.
- Не удаляет и не трогает исходники.

> Скрипт передаёт содержимое файла через stdin, чтобы путь с пробелами и `%VAR%` не проходил через `cmd.exe` на Windows. Коды возврата соответствуют справке `anydoc --help` версии 0.2.4.

## Протестировано (06.08.2026, песочница Cowork, Node 22, Linux/macOS)

- `.csv` и `.docx` с кириллицей — конвертация корректна, кириллица не теряется.
- Папка с двумя файлами одного имени, разных расширений — найдена и починена коллизия имён до релиза (см. [CHANGELOG](CHANGELOG.md)).
- Путь с пробелами и кириллицей в имени файла.
- Несуществующий путь в аргументах — пропускается с понятным сообщением, batch не падает.
- `convert.js` — та же батарея тестов повторена и прошла (рекурсивная папка, коллизия имён, кириллица, вложенная подпапка, missing path).

**Автоматически проверено на Windows (CI, 07.10.2026):** CSV и настоящий DOCX с пробелами и `%TEMP%` в имени конвертируются; тест проверяет текст DOCX и отсутствие перезаписи при совпадении имён. **Не проверено на пользовательском Windows-компьютере:** установка скилла и боевая пачка документов. Также пока не проверены вживую `.pptx`, `.xlsx`, `.pdf`, `.epub`. Проверил на своих файлах — [сообщи результат](https://github.com/ilyautov/doc2md/issues).

## Чем отличается от upstream-скилла anydoc

`firecrawl/anydoc` публикует свой минимальный skill (`npx skills add firecrawl/anydoc`) — конвертирует один файл за раз, без пакетной обработки, без сводки по batch и без русской документации. doc2md достраивает именно это: пачка/папка на вход, честная сводка `OK`/`ПРОПУСК`/`ОШИБКА`, явная пометка PDF, которым нужен OCR, кросс-платформенная Node-версия, документация на русском.

## Источник

Обёртка над [github.com/firecrawl/anydoc](https://github.com/firecrawl/anydoc) (MIT, Rust). По собственному бенчмарку авторов (⚠️ вендорские цифры, независимо не перепроверялись) против libreoffice/unstructured/markitdown/pandoc/docling/mammoth на 100 документах — anydoc первым местом по качеству на всех 14 форматах и на два порядка быстрее конкурентов. Подробнее — [SOURCES.md](SOURCES.md).

## Автор

Илья Утов — [t.me/gorilla_under_hood](https://t.me/gorilla_under_hood)

## Лицензия

MIT — см. [LICENSE](LICENSE). Движок anydoc — тоже MIT.

---

## Рядом стоят

- [**humanizer-ru**](https://github.com/ilyautov/humanizer-ru): убирает следы нейросети из русского текста
- [**marketplaces-mcp-ru**](https://github.com/ilyautov/marketplaces-mcp-ru): Wildberries, Ozon, Яндекс Маркет и Авито прямо из агента
- [**small-business-ru**](https://github.com/ilyautov/small-business-ru): 34 скилла для малого бизнеса, считают налоги и проверяют контрагента по ИНН
- [**consilium-principis**](https://github.com/ilyautov/consilium-principis): совет мыслителей, где каждая цитата сверяется дословно
- [**hefest**](https://github.com/ilyautov/hefest): химическая безопасность завода, целиком офлайн

Все проекты одним списком, разобранные по назначению: [ilyautov.github.io](https://ilyautov.github.io/). Исходники: [github.com/ilyautov](https://github.com/ilyautov). Пригодилось, поставьте звезду: по ней это находят другие.

Сделал [Илья Утов](https://github.com/ilyautov), лаборатория прикладного ИИ [AI Frontier](https://aifrontier.tech).
