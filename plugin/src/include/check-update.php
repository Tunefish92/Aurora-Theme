<?php
// "Check for updates" on the settings page: compares the newest GitHub release with the
// installed version. Nothing is installed here.
//   POST  returns {"installed", "available", "channel", "newer", "switch", "page", "plg", "message"}
//         or {"error"}; "switch": a dev build is installed and the stable release is offered.
// Unraid checks its csrf_token on every POST before this file runs.
require __DIR__ . '/UpdateLib.php';

header('Content-Type: application/json');
header('Cache-Control: no-store');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'POST only']);
    exit;
}

$installed = aurora_installed_version();
$latest = aurora_latest_release();
if (isset($latest['error'])) {
    http_response_code(502);
    echo json_encode(['installed' => $installed, 'error' => $latest['error']]);
    exit;
}
$newer = strcmp($latest['version'], $installed) > 0;
// A dev build is installed but the channel is stable again: the newest stable release is older
// than the dev build, so it is offered as a switch back (installed with "forced").
$switch = !$newer && aurora_is_dev($installed) && aurora_channel() === 'stable' && !aurora_is_dev($latest['version']);
echo json_encode([
    'installed' => $installed,
    'available' => $latest['version'],
    'channel' => aurora_channel(),
    'newer' => $newer,
    'switch' => $switch,
    'page' => $latest['page'],
    'plg' => $latest['plg'],
    'message' => $switch
        ? aurora_t('You are on the dev build {0}. The stable channel\'s newest release is {1}.', $installed, $latest['version'])
        : ($newer
        ? (aurora_is_dev($latest['version'])
            ? aurora_t('Dev build {0} is available on GitHub (installed: {1}).', $latest['version'], $installed)
            : aurora_t('Version {0} is available on GitHub (installed: {1}).', $latest['version'], $installed))
        : (strcmp($installed, $latest['version']) > 0
            ? aurora_t('Installed version {0} is newer than the newest release ({1}).', $installed, $latest['version'])
            : (aurora_channel() === 'dev'
                ? aurora_t('Installed version {0} is the newest build.', $installed)
                : aurora_t('Installed version {0} is the newest release.', $installed)))),
]);
