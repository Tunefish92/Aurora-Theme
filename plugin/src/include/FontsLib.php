<?php

/**
 * Custom fonts (#50): the "Custom" choice of the Fonts setting.
 *
 * The text, heading and code fonts are each a font family name: a font installed on the device
 * that shows the webGUI, or a font file uploaded on the settings page. Uploaded files are kept on
 * the flash drive in AURORA_FONT_DIR, named by their SHA-1, and served by fonts.php; fonts.json
 * there maps each family name to its file. Files are checked by their content (WOFF2, WOFF,
 * TrueType or OpenType), whatever they are called. Family names keep letters, digits, spaces,
 * dots, hyphens and underscores only, so they can never close the CSS they are written into.
 */

require_once __DIR__ . '/Lang.php';

const AURORA_FONT_DIR = '/boot/config/plugins/Aurora-Theme/fonts';
const AURORA_FONT_MAX_BYTES = 2097152;
const AURORA_FONT_MAX_FILES = 20;
const AURORA_FONT_MIME = ['woff2' => 'font/woff2', 'woff' => 'font/woff', 'ttf' => 'font/ttf', 'otf' => 'font/otf'];
const AURORA_FONT_FORMAT = ['woff2' => 'woff2', 'woff' => 'woff', 'ttf' => 'truetype', 'otf' => 'opentype'];
const AURORA_FONT_FALLBACK = [
    'text' => 'system-ui, -apple-system, "Segoe UI", sans-serif',
    'mono' => 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace',
];

/**
 * A font family name as it may be used: unwanted characters dropped, spaces collapsed, at most 60
 * characters. '' when nothing usable is left.
 */
function aurora_font_family(string $name): string
{
    $name = preg_replace('/[^A-Za-z0-9 ._-]+/', '', $name);
    $name = trim(preg_replace('/\s+/', ' ', (string) $name));
    return substr($name, 0, 60);
}

/**
 * The type of font bytes from their first bytes: 'woff2', 'woff', 'ttf', 'otf', or '' for
 * anything else.
 */
function aurora_font_type(string $bytes): string
{
    $head = substr($bytes, 0, 4);
    if ($head === 'wOF2') {
        return 'woff2';
    }
    if ($head === 'wOFF') {
        return 'woff';
    }
    if ($head === "\x00\x01\x00\x00" || $head === 'true') {
        return 'ttf';
    }
    if ($head === 'OTTO') {
        return 'otf';
    }
    return '';
}

/**
 * The uploaded fonts in $dir: family name => file name ("<sha1>.<ext>"). Entries whose file is
 * missing or whose name or file is not valid are left out.
 *
 * @return array<string, string>
 */
function aurora_fonts(string $dir = AURORA_FONT_DIR): array
{
    $stored = json_decode((string) @file_get_contents("$dir/fonts.json"), true);
    $fonts = [];
    foreach (is_array($stored) ? $stored : [] as $family => $file) {
        if (!is_string($family) || !is_string($file) || aurora_font_family($family) !== $family || $family === '') {
            continue;
        }
        if (preg_match('/^[0-9a-f]{40}\.(woff2|woff|ttf|otf)$/', $file) && is_file("$dir/$file")) {
            $fonts[$family] = $file;
        }
    }
    ksort($fonts, SORT_NATURAL | SORT_FLAG_CASE);
    return $fonts;
}

/**
 * Writes the list of uploaded fonts and deletes font files no family uses any more. Returns
 * false when the list could not be written.
 *
 * @param array<string, string> $fonts family name => file name
 */
function aurora_fonts_save(array $fonts, string $dir = AURORA_FONT_DIR): bool
{
    if (@file_put_contents("$dir/fonts.json", json_encode((object) $fonts, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES), LOCK_EX) === false) {
        return false;
    }
    $used = array_flip(array_values($fonts));
    foreach (glob("$dir/*.{woff2,woff,ttf,otf}", GLOB_BRACE) ?: [] as $path) {
        if (!isset($used[basename($path)])) {
            @unlink($path);
        }
    }
    return true;
}

/**
 * Stores an uploaded font file under the family name $name (replacing an earlier file of that
 * name) and returns [the uploaded fonts, error]; exactly one of them is empty.
 *
 * @return array{0: array<string, string>, 1: string}
 */
function aurora_font_store(string $name, string $bytes, string $dir = AURORA_FONT_DIR): array
{
    $family = aurora_font_family($name);
    if ($family === '') {
        return [[], aurora_t('Enter a name for the font.')];
    }
    if ($bytes === '') {
        return [[], aurora_t('The file is empty.')];
    }
    if (strlen($bytes) > AURORA_FONT_MAX_BYTES) {
        return [[], aurora_t('The font file is larger than 2 MB.')];
    }
    $type = aurora_font_type($bytes);
    if ($type === '') {
        return [[], aurora_t('This is not a WOFF2, WOFF, TTF or OTF font file.')];
    }
    if (!is_dir($dir) && !@mkdir($dir, 0755, true)) {
        return [[], aurora_t('Could not create {0}.', $dir)];
    }
    $fonts = aurora_fonts($dir);
    if (!isset($fonts[$family]) && count($fonts) >= AURORA_FONT_MAX_FILES) {
        return [[], aurora_t('At most {0} fonts can be uploaded. Delete one first.', (string) AURORA_FONT_MAX_FILES)];
    }
    $file = sha1($bytes) . '.' . $type;
    if (!is_file("$dir/$file") && @file_put_contents("$dir/$file", $bytes, LOCK_EX) === false) {
        return [[], aurora_t('Could not save the font on the flash drive.')];
    }
    $fonts[$family] = $file;
    if (!aurora_fonts_save($fonts, $dir)) {
        return [[], aurora_t('Could not save the font on the flash drive.')];
    }
    return [aurora_fonts($dir), ''];
}

/**
 * Deletes the uploaded font of a family and returns the uploaded fonts that are left.
 *
 * @return array<string, string>
 */
function aurora_font_delete(string $name, string $dir = AURORA_FONT_DIR): array
{
    $fonts = aurora_fonts($dir);
    $family = aurora_font_family($name);
    if ($family !== '' && isset($fonts[$family])) {
        unset($fonts[$family]);
        aurora_fonts_save($fonts, $dir);
    }
    return aurora_fonts($dir);
}

/**
 * The stylesheet for the "Custom" fonts: an @font-face rule for each uploaded font one of the
 * three settings names (whatever its capitals), then the theme's font variables. An empty
 * heading font follows the text font; an empty text or code font keeps the theme's (Inter, the
 * system's monospace font).
 *
 * @param array<string, string> $settings the plugin's settings (font_text, font_heading, font_mono)
 * @param array<string, string> $fonts    the uploaded fonts, family name => file name
 * @param string                $url      the address of fonts.php
 */
function aurora_fonts_css(array $settings, array $fonts, string $url): string
{
    $text = aurora_font_family((string) ($settings['font_text'] ?? ''));
    $heading = aurora_font_family((string) ($settings['font_heading'] ?? ''));
    $mono = aurora_font_family((string) ($settings['font_mono'] ?? ''));
    $rules = [];
    // Typed names match uploaded ones whatever their capitals.
    $uploaded = array_change_key_case($fonts, CASE_LOWER);
    foreach (array_unique(array_filter([$text, $heading, $mono])) as $family) {
        if (!isset($uploaded[strtolower($family)])) {
            continue;
        }
        $file = $uploaded[strtolower($family)];
        $format = AURORA_FONT_FORMAT[pathinfo($file, PATHINFO_EXTENSION)];
        // One file for every weight: a variable font covers them all, a fixed one is used as it is.
        $rules[] = "@font-face { font-family: \"$family\"; font-weight: 100 900; font-style: normal; font-display: swap; src: url(\"$url?file=$file\") format(\"$format\"); }";
    }
    $variables = [];
    if ($text !== '') {
        $variables[] = "--tp-font-body: \"$text\", " . AURORA_FONT_FALLBACK['text'] . ';';
    }
    if ($heading !== '') {
        $variables[] = "--tp-font-heading: \"$heading\", var(--tp-font-body);";
    } elseif ($text !== '') {
        $variables[] = '--tp-font-heading: var(--tp-font-body);';
    }
    if ($mono !== '') {
        $variables[] = "--tp-font-mono: \"$mono\", " . AURORA_FONT_FALLBACK['mono'] . ';';
    }
    if ($variables) {
        $rules[] = ':root:root:root { ' . implode(' ', $variables) . ' }';
    }
    return implode("\n", $rules);
}
