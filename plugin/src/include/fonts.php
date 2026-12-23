<?php
// Custom fonts uploaded on the settings page (#50); see FontsLib.php.
//   GET  ?file=<sha1>.<ext>                     the stored font file
//   GET  (no file)                              {"fonts": ["family", ...]}
//   POST action=upload, family=<name>, data=<base64>   stores a font file under that name
//   POST action=delete, family=<name>           deletes it
// The POSTs answer {"fonts": [...]} or {"error": "..."}. Which font is used for what is saved
// with the other settings. Unraid checks its csrf_token on every POST before this file runs.
// The POSTs are URL-encoded forms: a multipart body never reaches this file, because Unraid's
// login check in front of it waits for that body for ever (see group-icons.php).

require_once __DIR__ . '/FontsLib.php';

/**
 * Sends a JSON answer with the given HTTP status and ends the request.
 */
function aurora_font_answer(array $answer, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json');
    header('Cache-Control: no-store');
    echo json_encode($answer);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    $name = (string) ($_GET['file'] ?? '');
    if ($name === '') {
        aurora_font_answer(['fonts' => array_keys(aurora_fonts())]);
    }
    if (!preg_match('/^[0-9a-f]{40}\.(woff2|woff|ttf|otf)$/', $name, $match) || !is_file(AURORA_FONT_DIR . '/' . $name)) {
        http_response_code(404);
        exit;
    }
    // Named by content, so it never changes; served as a font only, never run as a page.
    header('Content-Type: ' . AURORA_FONT_MIME[$match[1]]);
    header('X-Content-Type-Options: nosniff');
    header("Content-Security-Policy: default-src 'none'; sandbox");
    header('Cache-Control: private, max-age=31536000, immutable');
    readfile(AURORA_FONT_DIR . '/' . $name);
    exit;
}

$action = (string) ($_POST['action'] ?? '');
$family = (string) ($_POST['family'] ?? '');
if ($action === 'upload') {
    $data = (string) ($_POST['data'] ?? '');
    // Base64 makes 4 characters of 3 bytes.
    if (strlen($data) > intdiv(AURORA_FONT_MAX_BYTES + 2, 3) * 4) {
        aurora_font_answer(['error' => aurora_t('The font file is larger than 2 MB.')], 400);
    }
    $bytes = base64_decode($data, true);
    if (!is_string($bytes) || $bytes === '') {
        aurora_font_answer(['error' => aurora_t('No font file was received.')], 400);
    }
    [$fonts, $error] = aurora_font_store($family, $bytes);
    if ($error !== '') {
        aurora_font_answer(['error' => $error], 400);
    }
    aurora_font_answer(['fonts' => array_keys($fonts)]);
}
if ($action === 'delete') {
    aurora_font_answer(['fonts' => array_keys(aurora_font_delete($family))]);
}
aurora_font_answer(['error' => aurora_t('Unknown action.')], 400);
