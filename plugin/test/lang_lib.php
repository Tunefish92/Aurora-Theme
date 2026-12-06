<?php
// Checks include/Lang.php (#44): which language is used, that a text without a translation stays
// English, placeholders, the user's own file on the flash drive laid over the bundled one, the
// labels handed to the stylesheets, and that the theme's texts are found by Unraid's own
// translation function. Uses temporary directories, never the server's.
//
// Usage: php plugin/test/lang_lib.php   (exits with 1 on a failure)

$work = sys_get_temp_dir() . '/aurora-lang-' . getmypid();
mkdir("$work/bundled", 0777, true);
mkdir("$work/user", 0777, true);
define('AURORA_LANG_DIR', "$work/bundled");
define('AURORA_LANG_USER_DIR', "$work/user");
// Made-up translations: brackets around the English text, so a look tells what was translated.
file_put_contents("$work/bundled/xx_XX.json", json_encode([
    'Loading apps…' => '[Loading apps…]',
    'Array' => '[Array]',
    '{0} of {1} running' => '[{1} / {0}]',
    'Quick actions' => 'A "quoted" \\ <label>',
    'Not translated yet' => '',
    'Check for updates' => '[Check for updates]',
    'It follows **Black**: the dark one.' => '[**Black**]',
    'Enabled' => '[Enabled, the theme\'s]',
    'broken' => 42,
]));
file_put_contents("$work/user/xx_XX.json", json_encode(['Array' => '[Array, my own]']));
file_put_contents("$work/bundled/yy_YY.json", 'not json');

$display = ['locale' => 'xx_XX'];
require __DIR__ . '/../src/include/Lang.php';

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

check('the language is Unraid\'s', aurora_locale() === 'xx_XX');
check('a translated text', aurora_t('Loading apps…') === '[Loading apps…]');
check('a text without a translation stays English', aurora_t('Never translated') === 'Never translated');
check('an empty translation stays English', aurora_t('Not translated yet') === 'Not translated yet');
check('an entry that is not text is left out', aurora_t('broken') === 'broken');
check('placeholders, in the translation\'s order', aurora_t('{0} of {1} running', 3, 5) === '[5 / 3]');
check('a value that looks like a placeholder is left alone', aurora_t('"{0}" ({1})', 'fixture {1}.png', '12 KB') === '"fixture {1}.png" (12 KB)');
check('placeholders in English', aurora_t('Version {0}', '1.2') === 'Version 1.2');
check('the user\'s file wins over the bundled one', aurora_t('Array') === '[Array, my own]');
check('escaped for HTML', aurora_te('Quick actions') === 'A &quot;quoted&quot; \\ &lt;label&gt;');
check('as a script literal', aurora_tj('Quick actions') === '"A \\u0022quoted\\u0022 \\\\ \\u003Clabel\\u003E"');
check('a language without a file', aurora_lang('zz_ZZ') === []);
check('a broken file counts as none', aurora_lang('yy_YY') === []);
check('a name that is not a locale', aurora_lang('../xx_XX') === [] && aurora_lang('') === []);
check('a version for the script address', aurora_lang_version() > 0 && aurora_lang_version('zz_ZZ') === 0);

$css = aurora_lang_css();
check('stylesheet labels: translated ones only', strpos($css, '--tp-t-array: "[Array, my own]";') !== false && strpos($css, '--tp-t-idle') === false);
check('stylesheet labels: quote, backslash and < escaped', strpos($css, '--tp-t-quick-actions: "A \\"quoted\\" \\\\ \\3c label>";') !== false);
check('every stylesheet label has a name and a text', count(AURORA_LANG_CSS) >= 7 && !in_array('', AURORA_LANG_CSS, true));

$scripts = aurora_lang_scripts();
check('scripts: the texts, then the lookup', preg_match('~lang-js\.php\?locale=xx_XX&amp;v=\d+"></script>\s*<script src="[^"]*scripts/lang\.js~', $scripts) === 1);

// Unraid's own lookup (Translations.php, copied in short: the key is the text without its
// punctuation). The pack's "Enabled" must win; the theme's texts must be found.
$language = ['Enabled' => 'Aktiviert'];
aurora_lang_unraid();
$unraidKey = function (string $text): string {
    return preg_replace(['/\&amp;|[\?\{\}\|\&\~\!\[\]\(\)\/\\\\:\*^\.\"\']|<.+?\/?>/', '/^(null|yes|no|true|false|on|off|none)$/i', '/  +/'], ['', '$1.', ' '], trim($text));
};
check('Unraid finds a theme text', ($language[$unraidKey('Check for updates')] ?? '') === '[Check for updates]');
check('Unraid finds a text with punctuation and bold marks', ($language[$unraidKey('It follows **Black**: the dark one.')] ?? '') === '[**Black**]');
check('the language pack\'s own word is kept', $language['Enabled'] === 'Aktiviert');

array_map('unlink', glob("$work/*/*.json"));
rmdir("$work/bundled");
rmdir("$work/user");
rmdir($work);
exit($failures ? 1 : 0);
