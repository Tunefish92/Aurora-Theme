#!/usr/bin/env python3
"""Lists every text of the theme that can be translated, and checks the translations (#44).

The theme's sources hold the English text; a language is one file, plugin/src/lang/<locale>.json
("de_DE", "zh_CN": Unraid's name for the language), mapping each English text to its translation.
This script collects the texts from the sources:

  scripts (*.js)        t('...')
  PHP and pages         aurora_t('...'), aurora_te('...'), aurora_tj('...')
  pages (*.page)        _(...)_ and _('...'), Unraid's own marks, and the tab's Title
  stylesheets           content: var(--tp-t-..., "...") with the names in include/Lang.php

  python3 plugin/lang.py           writes plugin/lang/template.json: every text with an empty
                                   translation, to copy to plugin/src/lang/<locale>.json
  python3 plugin/lang.py --check   fails when the template is out of date, a stylesheet label
                                   and Lang.php disagree, or a translation file is broken (not
                                   JSON, placeholders such as {0} that differ from the English
                                   text); lists what each language still lacks

For a reviewer who works in a spreadsheet instead of a JSON file:

  python3 plugin/lang.py --export zh_CN [file.csv]   writes the language as a table: English,
                                   Translation, an empty Correction column and where the text
                                   shows (default file: plugin/lang/review/zh_CN.csv, not in git)
  python3 plugin/lang.py --import zh_CN file.csv     takes the table back into
                                   plugin/src/lang/zh_CN.json; a filled Correction replaces
                                   the Translation next to it
"""
import csv
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
SHEETS = [ROOT.parent / "unraid-tapeory.css", *sorted((SRC / "styles").glob("*.css"))]
TEMPLATE = ROOT / "lang" / "template.json"
LANG_DIR = SRC / "lang"

REVIEW_DIR = ROOT / "lang" / "review"
COLUMNS = ["English", "Translation", "Correction", "Shown on"]
# Where a text shows, for the reviewer: by the source file it comes from.
AREAS = [
    ("AuroraThemeSettings.page", "Aurora's settings page"),
    ("Stats.page", "Stats page"),
    ("stats.js", "Stats page"),
    ("updated.js", "\"What's new\" window after an update"),
    ("UpdateLib.php", "Updates (settings page, notifications)"),
    ("check-update.php", "Updates (settings page, notifications)"),
    ("autoupdate.php", "Updates (settings page, notifications)"),
    ("GroupIconsLib.php", "Group icon picker (Docker, VMs)"),
    ("group-icons.php", "Group icon picker (Docker, VMs)"),
    ("AuroraTheme.page", "Every page (top bar, footer)"),
    ("Lang.php", "Labels on the Dashboard, Docker tab and sidebar"),
    ("enhance.js", "Dashboard, Main, Docker, VMs, Users, Settings and Tools pages"),
]

QUOTED = r"'((?:[^'\\]|\\.)*)'"
SCRIPT_CALL = re.compile(r"(?<![\w.$])t\(" + QUOTED)
PHP_CALL = re.compile(r"\baurora_t[ej]?\(" + QUOTED)
PAGE_MARK = re.compile(r"_\((.+?)\)_")
PAGE_CALL = re.compile(r"(?<![\w$>])_\((['\"])((?:(?!\1)[^\\]|\\.)+)\1\)")
PAGE_TITLE = re.compile(r'^Title="([^"]+)"', re.M)
SHEET_LABEL = re.compile(r'var\((--tp-t-[a-z0-9-]+),\s*"((?:[^"\\]|\\.)*)"\)')
PHP_LABEL = re.compile(r"'(--tp-t-[a-z0-9-]+)'\s*=>\s*" + QUOTED)
PLACEHOLDER = re.compile(r"\{\d+\}")


def unquote(text):
    """The text of a single- or double-quoted literal: \\' \\" and \\\\ without their backslash."""
    return re.sub(r"\\(['\"\\])", r"\1", text)


def collect():
    """Every translatable text with the files it is in, and the problems found on the way."""
    texts = {}
    problems = []

    def add(text, path):
        """Notes one text and where it was found."""
        if text.strip():
            texts.setdefault(text, set()).add(str(path.relative_to(ROOT.parent)))

    for path in sorted(SRC.rglob("*")):
        if not path.is_file() or path.suffix not in {".js", ".php", ".page"}:
            continue
        source = path.read_text(encoding="utf-8")
        if path.suffix == ".js":
            for match in SCRIPT_CALL.finditer(source):
                add(unquote(match.group(1)), path)
            # A call whose text the list above cannot read (a variable, a template literal).
            for match in re.finditer(r"(?<![\w.$])t\((?!')[^)]{0,40}", source):
                line = source.count("\n", 0, match.start()) + 1
                problems.append(f"{path.relative_to(ROOT.parent)}:{line}: t() needs a plain 'text' as its first argument: {match.group(0)}")
            continue
        for match in PHP_CALL.finditer(source):
            add(unquote(match.group(1)), path)
        if path.suffix == ".page":
            for match in PAGE_MARK.finditer(source):
                add(match.group(1).strip(), path)
            for match in PAGE_CALL.finditer(source):
                add(unquote(match.group(2)), path)
            for match in PAGE_TITLE.finditer(source.split("\n---\n", 1)[0]):
                add(match.group(1), path)

    # Labels drawn by the stylesheets: the names and texts in Lang.php must be the sheets'.
    lang_php = SRC / "include" / "Lang.php"
    known = dict((name, unquote(text)) for name, text in PHP_LABEL.findall(lang_php.read_text(encoding="utf-8")))
    used = {}
    for sheet in SHEETS:
        for name, text in SHEET_LABEL.findall(sheet.read_text(encoding="utf-8")):
            used[name] = unquote(text)
            add(unquote(text), lang_php)
    for name in sorted(set(known) | set(used)):
        if known.get(name) != used.get(name):
            problems.append(f"stylesheet label {name}: Lang.php has {known.get(name)!r}, the stylesheets have {used.get(name)!r}")
    return texts, problems


def placeholders_differ(english, translation):
    """True when a translation does not hold exactly the placeholders of its English text."""
    return sorted(PLACEHOLDER.findall(english)) != sorted(PLACEHOLDER.findall(translation))


def area(files):
    """Where a text from these source files shows, in words a reviewer can use."""
    names = {Path(file).name for file in files}
    found = []
    for name, label in AREAS:
        if name in names and label not in found:
            found.append(label)
    return "; ".join(found)


def export_review(locale, target, texts):
    """Writes a language as a table for a spreadsheet: one row per text, grouped by where it shows."""
    source = LANG_DIR / f"{locale}.json"
    known = json.loads(source.read_text(encoding="utf-8")) if source.is_file() else {}
    rows = sorted(((area(files), text) for text, files in texts.items()), key=lambda row: (row[0].lower(), row[1].lower()))
    target.parent.mkdir(parents=True, exist_ok=True)
    # With a byte order mark, so Excel and WPS read the file as UTF-8.
    with target.open("w", encoding="utf-8-sig", newline="") as file:
        table = csv.writer(file)
        table.writerow(COLUMNS)
        for shown, text in rows:
            table.writerow([text, known.get(text, ""), "", shown])
    print(f"wrote {target}: {len(rows)} texts, {sum(1 for _, text in rows if known.get(text))} with a translation")


def import_review(locale, source, texts):
    """
    Takes a reviewed table back into the language's file. A filled Correction wins over the
    Translation next to it; a row whose English text the theme no longer has, or whose
    placeholders differ, is reported and left out.
    """
    content = source.read_text(encoding="utf-8-sig")
    # A spreadsheet may save with semicolons or tabs instead of commas.
    first = content.split("\n", 1)[0]
    delimiter = max(",;\t", key=first.count)
    rows = list(csv.reader(content.splitlines(keepends=True), delimiter=delimiter))
    head = [cell.strip().lower() for cell in rows[0]] if rows else []
    if "english" not in head or "translation" not in head:
        print(f"FAIL {source}: the first row must name the columns {', '.join(COLUMNS)}")
        return 1
    column = {name: head.index(name) for name in ("english", "translation", "correction") if name in head}

    def cell(row, name):
        """One cell of a row; empty when the row is short or the column is missing."""
        index = column.get(name)
        return row[index].strip() if index is not None and index < len(row) else ""

    target = LANG_DIR / f"{locale}.json"
    data = json.loads(target.read_text(encoding="utf-8")) if target.is_file() else {}
    problems = []
    corrected = 0
    for number, row in enumerate(rows[1:], start=2):
        english = row[column["english"]] if column["english"] < len(row) else ""
        translation = cell(row, "correction") or cell(row, "translation")
        if not english.strip():
            continue
        if english not in texts:
            problems.append(f"row {number}: the theme has no text {english!r}")
        elif translation and placeholders_differ(english, translation):
            problems.append(f"row {number}: placeholders differ in {english!r}")
        else:
            corrected += 1 if cell(row, "correction") and cell(row, "correction") != data.get(english, "") else 0
            data[english] = translation
    LANG_DIR.mkdir(exist_ok=True)
    ordered = {text: data.get(text, "") for text in sorted(texts, key=str.lower)}
    target.write_text(json.dumps(ordered, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {target.relative_to(ROOT.parent)}: {sum(1 for value in ordered.values() if value)} of {len(ordered)} texts translated, {corrected} corrected")
    for problem in problems:
        print(f"FAIL {source.name}, {problem}")
    return 1 if problems else 0


def main():
    """Writes the template, or with --check verifies it and every translation file."""
    arguments = sys.argv[1:]
    check = "--check" in arguments
    texts, problems = collect()
    for option in ("--export", "--import"):
        if option not in arguments:
            continue
        rest = arguments[arguments.index(option) + 1:]
        if not rest or not re.fullmatch(r"[a-z]{2,3}_[A-Z]{2}", rest[0]) or (option == "--import" and len(rest) < 2):
            sys.exit(f"usage: lang.py {option} <locale such as zh_CN> {'<file.csv>' if option == '--import' else '[file.csv]'}")
        if option == "--export":
            export_review(rest[0], Path(rest[1]) if len(rest) > 1 else REVIEW_DIR / f"{rest[0]}.csv", texts)
            sys.exit(0)
        sys.exit(import_review(rest[0], Path(rest[1]), texts))
    template = json.dumps({text: "" for text in sorted(texts, key=str.lower)}, ensure_ascii=False, indent=2) + "\n"
    if check:
        if not TEMPLATE.is_file() or TEMPLATE.read_text(encoding="utf-8") != template:
            problems.append("plugin/lang/template.json is out of date: run python3 plugin/lang.py")
    else:
        TEMPLATE.parent.mkdir(exist_ok=True)
        TEMPLATE.write_text(template, encoding="utf-8")
        print(f"wrote {TEMPLATE.relative_to(ROOT.parent)}: {len(texts)} texts")

    for path in sorted(LANG_DIR.glob("*.json")) if LANG_DIR.is_dir() else []:
        name = path.relative_to(ROOT.parent)
        if not re.fullmatch(r"[a-z]{2,3}_[A-Z]{2}\.json", path.name):
            problems.append(f"{name}: the file name must be Unraid's name of the language, such as de_DE.json")
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except ValueError as error:
            problems.append(f"{name}: not valid JSON ({error})")
            continue
        if not isinstance(data, dict) or not all(isinstance(value, str) for value in data.values()):
            problems.append(f"{name}: must be one object of \"English text\": \"translation\"")
            continue
        for english, translation in data.items():
            if translation and placeholders_differ(english, translation):
                problems.append(f"{name}: placeholders differ in {english!r}")
            if "]]>" in translation:
                problems.append(f"{name}: a translation contains ]]>, which the plugin file cannot hold")
        missing = [text for text in texts if not data.get(text)]
        unknown = [text for text in data if text not in texts]
        print(f"{name}: {len(texts) - len(missing)} of {len(texts)} texts translated"
              + (f", {len(unknown)} no longer used" if unknown else ""))
        for text in (missing[:20] if check else []):
            print(f"  missing: {text}")

    for problem in problems:
        print(f"FAIL {problem}")
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
