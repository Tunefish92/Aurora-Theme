<?php
// The theme's translations for its scripts (#44): sets window.auroraLang to the texts of the
// locale in the address, which scripts/lang.js looks texts up in. A GET without side effects;
// the address carries a version (aurora_lang_version()), so browsers may keep the answer.
require_once __DIR__ . '/Lang.php';

$locale = (string) ($_GET['locale'] ?? '');
header('Content-Type: text/javascript; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: private, max-age=31536000, immutable');
echo 'window.auroraLang = ' . json_encode((object) aurora_lang($locale), JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP) . ";\n";
