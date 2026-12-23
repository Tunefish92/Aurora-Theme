<?php
// Checks FontsLib.php (#50): which font names are kept, how font files are recognised, stored,
// replaced and deleted on the flash drive, that a changed fonts.json cannot point anywhere else,
// and the stylesheet the "Custom" fonts setting writes into every page.
//
// Usage: php plugin/test/fonts_lib.php   (exits with 1 on a failure)

require __DIR__ . '/../src/include/FontsLib.php';

$failures = 0;

/**
 * Prints one check's result and counts a failure.
 */
function check(string $label, bool $passed): void
{
    global $failures;
    echo ($passed ? 'ok   ' : 'FAIL ') . $label . "\n";
    if (!$passed) {
        $failures++;
    }
}

/**
 * Bytes that look like a font file of the given type, made unique by $salt.
 */
function font_bytes(string $type, string $salt = ''): string
{
    $head = ['woff2' => 'wOF2', 'woff' => 'wOFF', 'ttf' => "\x00\x01\x00\x00", 'otf' => 'OTTO'][$type];
    return $head . str_repeat("\x00", 60) . $salt;
}

/**
 * The font files (not fonts.json) in a folder, sorted.
 */
function font_files(string $dir): array
{
    $files = array_map('basename', glob("$dir/*.{woff2,woff,ttf,otf}", GLOB_BRACE) ?: []);
    sort($files);
    return $files;
}

// Names.
check('a plain name stays', aurora_font_family('JetBrains Mono') === 'JetBrains Mono');
check('spaces are tidied', aurora_font_family("  Fira   Code\t") === 'Fira Code');
check('quotes, braces and semicolons are dropped', aurora_font_family('"}; body { color: red') === 'body color red');
check('a name of nothing usable is empty', aurora_font_family('"";{}') === '');
check('at most 60 characters', strlen(aurora_font_family(str_repeat('a', 80))) === 60);

// Types by content.
foreach (['woff2', 'woff', 'ttf', 'otf'] as $type) {
    check("$type recognised by its first bytes", aurora_font_type(font_bytes($type)) === $type);
}
check('Apple TrueType ("true") is ttf', aurora_font_type('true' . str_repeat("\x00", 8)) === 'ttf');
check('a PNG is not a font', aurora_font_type("\x89PNG\r\n\x1a\n") === '');
check('a web page is not a font', aurora_font_type('<html><script>') === '');

// Storing and deleting.
$dir = sys_get_temp_dir() . '/aurora-fonts-' . getmypid();
[$fonts, $error] = aurora_font_store('JetBrains Mono', font_bytes('woff2', 'a'), $dir);
check('stored', $error === '' && array_keys($fonts) === ['JetBrains Mono']);
check('named by its SHA-1', font_files($dir) === [sha1(font_bytes('woff2', 'a')) . '.woff2']);
[$fonts, $error] = aurora_font_store('JetBrains Mono', font_bytes('ttf', 'b'), $dir);
check('a new file under the same name replaces the old one', $error === '' && font_files($dir) === [sha1(font_bytes('ttf', 'b')) . '.ttf']);
[$fonts] = aurora_font_store('Fira Code', font_bytes('otf', 'c'), $dir);
check('a second font', array_keys($fonts) === ['Fira Code', 'JetBrains Mono']);
[, $error] = aurora_font_store('Picture', "\x89PNG\r\n\x1a\n" . str_repeat("\x00", 20), $dir);
check('not a font: refused', $error === 'This is not a WOFF2, WOFF, TTF or OTF font file.');
[, $error] = aurora_font_store('Huge', 'wOF2' . str_repeat("\x00", AURORA_FONT_MAX_BYTES), $dir);
check('over 2 MB: refused', $error === 'The font file is larger than 2 MB.');
[, $error] = aurora_font_store('"{}', font_bytes('woff2', 'd'), $dir);
check('no usable name: refused', $error === 'Enter a name for the font.');
[, $error] = aurora_font_store('Empty', '', $dir);
check('empty file: refused', $error === 'The file is empty.');
$fonts = aurora_font_delete('Fira Code', $dir);
check('deleted, with its file', array_keys($fonts) === ['JetBrains Mono'] && count(font_files($dir)) === 1);
check('deleting a name that is not there changes nothing', array_keys(aurora_font_delete('Nothing', $dir)) === ['JetBrains Mono']);

// A fonts.json changed by hand: only valid names with a stored file of the right form count.
$stored = json_decode(file_get_contents("$dir/fonts.json"), true);
$stored['Evil'] = '../../../etc/passwd';
$stored['Missing'] = str_repeat('a', 40) . '.woff2';
$stored['Bad"Name'] = reset($stored);
file_put_contents("$dir/fonts.json", json_encode($stored));
check('a changed fonts.json cannot point elsewhere', array_keys(aurora_fonts($dir)) === ['JetBrains Mono']);

// At most AURORA_FONT_MAX_FILES fonts.
for ($index = 1; $index < AURORA_FONT_MAX_FILES; $index++) {
    aurora_font_store("Font $index", font_bytes('woff2', "n$index"), $dir);
}
[, $error] = aurora_font_store('One too many', font_bytes('woff2', 'x'), $dir);
check('at most ' . AURORA_FONT_MAX_FILES . ' fonts', count(aurora_fonts($dir)) === AURORA_FONT_MAX_FILES && $error === 'At most 20 fonts can be uploaded. Delete one first.');
[, $error] = aurora_font_store('JetBrains Mono', font_bytes('woff2', 'y'), $dir);
check('replacing one is still allowed at the limit', $error === '');

// The stylesheet.
$fonts = ['JetBrains Mono' => sha1('j') . '.woff2', 'Lexend' => sha1('l') . '.ttf'];
$url = '/plugins/Aurora-Theme/include/fonts.php';
$css = aurora_fonts_css(['font_text' => 'lexend', 'font_heading' => '', 'font_mono' => 'JetBrains Mono'], $fonts, $url);
check('an uploaded text font gets its @font-face, whatever its capitals', str_contains($css, '@font-face { font-family: "lexend"; font-weight: 100 900; font-style: normal; font-display: swap; src: url("' . $url . '?file=' . sha1('l') . '.ttf") format("truetype"); }'));
check('an uploaded code font gets its @font-face', str_contains($css, 'url("' . $url . '?file=' . sha1('j') . '.woff2") format("woff2")'));
check('text font with the system fonts behind it', str_contains($css, '--tp-font-body: "lexend", system-ui, -apple-system, "Segoe UI", sans-serif;'));
check('no heading font: headings use the text font', str_contains($css, '--tp-font-heading: var(--tp-font-body);'));
check('code font with the monospace fonts behind it', str_contains($css, '--tp-font-mono: "JetBrains Mono", ui-monospace,'));
$css = aurora_fonts_css(['font_text' => '', 'font_heading' => 'Georgia', 'font_mono' => ''], $fonts, $url);
check('an installed font: no @font-face, only the variable', !str_contains($css, '@font-face') && str_contains($css, '--tp-font-heading: "Georgia", var(--tp-font-body);'));
check('no text font: the theme\'s stays', !str_contains($css, '--tp-font-body:') && !str_contains($css, '--tp-font-mono:'));
check('nothing chosen: nothing written', aurora_fonts_css(['font_text' => ' ', 'font_heading' => '', 'font_mono' => ''], $fonts, $url) === '');
check('old settings without the keys: nothing written', aurora_fonts_css([], $fonts, $url) === '');
$css = aurora_fonts_css(['font_text' => 'X"; } body { display: none } :root { --a: "'], $fonts, $url);
check('a name cannot close the rule it is written into', substr_count($css, '{') === 1 && substr_count($css, '}') === 1 && !str_contains($css, 'display: none;'));
$css = aurora_fonts_css(['font_text' => '</style><script>alert(1)</script>'], $fonts, $url);
check('a name cannot end the style element', !str_contains($css, '<') && !str_contains($css, '>'));

foreach (glob("$dir/*") ?: [] as $file) {
    unlink($file);
}
rmdir($dir);
exit($failures ? 1 : 0);
