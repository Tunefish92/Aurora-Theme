# Translating Aurora Theme

Aurora follows the language chosen in Unraid (Settings → Display Settings → Language). Unraid's
language packs translate Unraid's own words; the text Aurora adds (its settings page, the Stats
page, labels on the Dashboard, Docker and VMs tabs, dialogs) comes from one file per language in
this repository.

English is the text in the sources. A text without a translation stays English, so a partly
translated file already works.

## Adding or improving a language

1. Find Unraid's name for the language: the folder name of its language pack, such as `de_DE`,
   `zh_CN`, `fr_FR` or `pt_BR`.
2. Copy `plugin/lang/template.json` to `plugin/src/lang/<name>.json`, for example
   `plugin/src/lang/zh_CN.json`. For an existing language, open its file.
3. Fill in the translations. Each line is `"English text": "translation"`:

   ```json
   {
     "Check for updates": "Nach Updates suchen",
     "{0} of {1} running": "{0} von {1} laufen"
   }
   ```

4. Run `python3 plugin/lang.py --check`. It says how many texts are translated, lists the missing
   ones and fails on a mistake in the file.
5. Open a pull request against the `dev` branch.

### Rules for a translation

- Leave the English text on the left exactly as it is; it is the key.
- Keep placeholders such as `{0}` and `{1}`. They stand for a number or a name and may move to
  where your language needs them.
- Keep marks as they are: `**bold**`, `` `code` `` (file names, addresses such as `?aurora=off`),
  and names of buttons in quotes should match the translated button.
- Leave an entry empty (`""`) if you are not sure; it stays English.
- Words Unraid's own language pack already has (Enabled, Disabled, Apply, the weekdays) are taken
  from the pack on Aurora's settings page, so the page matches the rest of Unraid.
- Names stay as they are: Aurora Theme, Unraid, Docker, FolderView Plus, GitHub.

## Reviewing in a spreadsheet

Who would rather not edit a JSON file can review a language as a table. The table of a language
that waits for review is in this repository: `plugin/lang/review/<name>.xlsx`, for example
[zh_CN.xlsx](../plugin/lang/review/zh_CN.xlsx). It opens in Excel, WPS, LibreOffice and Google
Sheets and has four columns: the English text, the current translation, an empty **Correction**
column and where the text shows.

1. Download the file and fill **Correction** only where the translation should change. Keep
   placeholders such as `{0}`.
2. Send the file back: attach it to the language's issue on GitHub, or open a pull request.

For maintainers:

- `python3 plugin/lang.py --export zh_CN` writes the table from `plugin/src/lang/zh_CN.json`
  (a workbook; give a file name ending in `.csv` for CSV).
- `python3 plugin/lang.py --import zh_CN <file>` takes a reviewed table (`.xlsx` or `.csv`) into
  `plugin/src/lang/zh_CN.json`: a filled Correction replaces the translation next to it. Rows
  with a missing placeholder or an English text the theme does not have are listed and left out.
- Write the table again after an import or after texts changed, and remove it once the review
  is done.

## Languages

- `zh_CN` (Simplified Chinese): written with the wording of Unraid's own Chinese language pack
  for the words both use, and reviewed by a native speaker (gldl137, #44) on 2026-12-06 without
  corrections.
- `es_ES` (Spanish, Spain): contributed by PoMpls (#49) on 2026-12-19, prepared with AI
  assistance and used on their Unraid 7.4.1 server. Checked with `lang.py --check` and on the fake
  server with Unraid's Spanish language pack; not reviewed by a second native speaker.

## Trying a translation on your server

Put the file on the flash drive as `/boot/config/plugins/Aurora-Theme/lang/<name>.json`, set
Unraid to that language and reload the page. A file there adds to the bundled translations and
replaces single texts, and it survives plugin updates. Delete it to go back to the bundled ones.

## For developers

- Scripts: `t('Text')`, with values `t('{0} of {1} running', running, total)`. The first argument
  is always one plain single-quoted text, never a variable or a text put together from parts, or
  the list of texts cannot find it. For a choice, translate both: `on ? t('On') : t('Off')`.
- PHP: `aurora_t('Text', ...)`, `aurora_te()` for HTML, `aurora_tj()` for a script literal
  (`include/Lang.php`).
- `.page` files: Unraid's marks `_(Text)_` and `_('Text')`; Aurora's translations are added to
  Unraid's on every page (`aurora_lang_unraid()`).
- Stylesheets: `content: var(--tp-t-name, "Text")` with the name and text listed in
  `AURORA_LANG_CSS` in `include/Lang.php`.
- After adding or changing a text run `python3 plugin/lang.py` to renew
  `plugin/lang/template.json` and commit it; CI runs `python3 plugin/lang.py --check`.
- One English text has one translation everywhere. Where two places need different words in
  another language, give them different English texts.
- To look at a language on the fake server: `LOCALE=zh_CN LANGPACK=<checkout of
  unraid/lang-zh_CN> SCREENSHOTS=<dir> plugin/test/translations.sh`.
- Not translated on purpose: messages in the browser console and the system log, the text of a
  GitHub issue opened from the settings page, and anything compared with Unraid's own text.
