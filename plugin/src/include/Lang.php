<?php
// Translations of the theme's own text (#44). Unraid's language packs only hold Unraid's words,
// so the theme brings a file per language: lang/<locale>.json maps each English text to its
// translation ("Loading apps…": "…"). English is the text in the sources and needs no file; a
// text without a translation stays English. The language is Unraid's own (Settings, Display
// Settings). A file of the same name in /boot/config/plugins/Aurora-Theme/lang/ adds to or
// replaces the bundled translations and survives updates.
//
// PHP prints text with aurora_t() / aurora_te(), the scripts with t() (scripts/lang.js, fed by
// include/lang-js.php), and labels drawn by the stylesheets come from the variables in
// AURORA_LANG_CSS (aurora_lang_css()). plugin/lang.py lists every text for translators.

// The checks (plugin/test/lang_lib.php) point these at their own directories first.
if (!defined('AURORA_LANG_DIR')) {
    define('AURORA_LANG_DIR', '/usr/local/emhttp/plugins/Aurora-Theme/lang');
}
if (!defined('AURORA_LANG_USER_DIR')) {
    define('AURORA_LANG_USER_DIR', '/boot/config/plugins/Aurora-Theme/lang');
}

// Labels the stylesheets draw with content: var(--tp-t-..., "English"), by variable.
const AURORA_LANG_CSS = [
    '--tp-t-array' => 'Array',
    '--tp-t-group' => 'Group',
    '--tp-t-spotlight' => 'SPOTLIGHT',
    '--tp-t-quick-actions' => 'Quick actions',
    '--tp-t-loading-apps' => 'Loading apps…',
    '--tp-t-idle' => 'idle',
    '--tp-t-gpu-apps' => 'Apps using the GPU',
];

/**
 * Unraid's language as a locale ("de_DE", "zh_CN"), or '' for English. Taken from the page's
 * display settings when Unraid has loaded them, otherwise from its settings file (endpoints and
 * cron scripts); anything that is not a locale name counts as English.
 */
function aurora_locale(): string
{
    static $locale = null;
    if ($locale === null) {
        $value = $GLOBALS['display']['locale'] ?? null;
        if ($value === null) {
            $cfg = @parse_ini_file('/boot/config/plugins/dynamix/dynamix.cfg', true);
            $value = is_array($cfg) ? ($cfg['display']['locale'] ?? '') : '';
        }
        $locale = preg_match('/^[a-z]{2,3}_[A-Z]{2}$/', (string) $value) && $value !== 'en_US' ? (string) $value : '';
    }
    return $locale;
}

/**
 * The translations in one file, English text => translation; empty when the file is missing or
 * not a JSON object. Entries that are not text, or are empty (not translated yet), are left out.
 */
function aurora_lang_read(string $file): array
{
    $data = is_file($file) ? json_decode((string) @file_get_contents($file), true) : null;
    if (!is_array($data)) {
        return [];
    }
    $texts = [];
    foreach ($data as $english => $translation) {
        if (is_string($english) && is_string($translation) && $translation !== '') {
            $texts[$english] = $translation;
        }
    }
    return $texts;
}

/**
 * The translations for a locale (default: Unraid's language): the bundled file, with the user's
 * own file on the flash drive laid over it. Empty for English and for a language without a file.
 */
function aurora_lang(?string $locale = null): array
{
    static $loaded = [];
    $locale = $locale ?? aurora_locale();
    if ($locale === '' || !preg_match('/^[a-z]{2,3}_[A-Z]{2}$/', $locale)) {
        return [];
    }
    if (!isset($loaded[$locale])) {
        $loaded[$locale] = array_merge(
            aurora_lang_read(AURORA_LANG_DIR . "/$locale.json"),
            aurora_lang_read(AURORA_LANG_USER_DIR . "/$locale.json")
        );
    }
    return $loaded[$locale];
}

/**
 * A text of the theme in Unraid's language, or as given when there is no translation. "{0}",
 * "{1}", ... in the text are replaced by the further arguments, so a translation can move them.
 * The result is plain text: escape it where it goes into HTML (aurora_te()).
 */
function aurora_t(string $text, ...$values): string
{
    $text = aurora_lang()[$text] ?? $text;
    $marks = [];
    foreach (array_values($values) as $index => $value) {
        $marks['{' . $index . '}'] = (string) $value;
    }
    // strtr() fills all of them in one pass, so a value that itself holds "{1}" is left alone.
    return $marks ? strtr($text, $marks) : $text;
}

/**
 * aurora_t(), escaped for HTML text and attribute values.
 */
function aurora_te(string $text, ...$values): string
{
    return htmlspecialchars(aurora_t($text, ...$values), ENT_QUOTES);
}

/**
 * A number that changes with the translation files of a locale, for the script address, so a
 * browser fetches the translations again after an update or an edit. 0 without translations.
 */
function aurora_lang_version(?string $locale = null): int
{
    $locale = $locale ?? aurora_locale();
    $version = 0;
    foreach ([AURORA_LANG_DIR, AURORA_LANG_USER_DIR] as $dir) {
        $version = max($version, (int) @filemtime("$dir/$locale.json"));
    }
    return $locale === '' ? 0 : $version;
}

/**
 * The style rule that hands the stylesheets their translated labels: one variable per label in
 * AURORA_LANG_CSS that has a translation, as a CSS string. '' when none has.
 */
function aurora_lang_css(): string
{
    $texts = aurora_lang();
    $rules = [];
    foreach (AURORA_LANG_CSS as $variable => $english) {
        if (isset($texts[$english])) {
            // A CSS string: backslash and quote escaped, line breaks and "<" (the rule sits in a
            // <style> element) as code points.
            $value = preg_replace_callback('/[\\\\"<\r\n]/', function ($match) {
                return in_array($match[0], ['\\', '"'], true) ? '\\' . $match[0] : '\\' . dechex(ord($match[0])) . ' ';
            }, $texts[$english]);
            $rules[] = "$variable: \"$value\";";
        }
    }
    return $rules ? ':root { ' . implode(' ', $rules) . ' }' : '';
}

/**
 * Adds the theme's translations to Unraid's own, so that text a page marks for Unraid's
 * translation (_(text)_ in a .page file, _('text') in PHP) is found. Unraid looks a text up
 * without its punctuation; the keys are shortened the same way (Translations.php, _()). A
 * text Unraid's language pack already knows keeps the pack's wording.
 */
function aurora_lang_unraid(): void
{
    global $language;
    static $done = false;
    if ($done || !is_array($language ?? null)) {
        return;
    }
    $done = true;
    foreach (aurora_lang() as $english => $translation) {
        $key = preg_replace(
            ['/\&amp;|[\?\{\}\|\&\~\!\[\]\(\)\/\\\\:\*^\.\"\']|<.+?\/?>/', '/^(null|yes|no|true|false|on|off|none)$/i', '/  +/'],
            ['', '$1.', ' '],
            trim($english)
        );
        if (!isset($language[$key])) {
            $language[$key] = $translation;
        }
    }
}

/**
 * aurora_t() as a JavaScript string literal, safe inside a <script> element.
 */
function aurora_tj(string $text, ...$values): string
{
    return json_encode(aurora_t($text, ...$values), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE);
}

/**
 * The <script> elements that give a page's scripts their translations: the texts of Unraid's
 * language (only when there is a translation file) and scripts/lang.js, which looks them up.
 * Printing them twice on a page does no harm.
 */
function aurora_lang_scripts(): string
{
    $base = '/plugins/Aurora-Theme';
    $out = '';
    if (aurora_lang()) {
        $out .= '<script src="' . $base . '/include/lang-js.php?locale=' . rawurlencode(aurora_locale()) . '&amp;v=' . aurora_lang_version() . '"></script>' . "\n";
    }
    return $out . '<script src="' . $base . '/scripts/lang.js?v=' . (int) @filemtime('/usr/local/emhttp' . $base . '/scripts/lang.js') . '"></script>' . "\n";
}
