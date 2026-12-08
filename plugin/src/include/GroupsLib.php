<?php
// Cleaning of the stored application groups (docker-groups.php), kept apart from the endpoint so
// plugin/test/groups_lib.php can check it without a request.
//
// A group is {"name", "containers": [...], "icon"?, "parent"?}. "parent" names the group it sits
// in (#47); groups can be nested three levels deep (GROUP_LEVELS in enhance.js).

require_once __DIR__ . '/GroupIconsLib.php';

const AURORA_GROUP_LEVELS = 3;

/**
 * Keeps only well-formed groups; a container can be in one group, the first that names it. An
 * icon is kept only in one of the forms GroupIconsLib.php accepts. A parent is kept when it names
 * another kept group (in that group's spelling), makes no loop and stays within
 * AURORA_GROUP_LEVELS; otherwise the group goes to the top level, so it never disappears.
 */
function tft_clean_groups($groups): array
{
    $clean = [];
    $seenGroups = [];
    $seenContainers = [];
    foreach (is_array($groups) ? array_slice($groups, 0, 100) : [] as $group) {
        $name = is_array($group) && is_string($group['name'] ?? null) ? trim(mb_substr($group['name'], 0, 60)) : '';
        if ($name === '' || isset($seenGroups[mb_strtolower($name)])) {
            continue;
        }
        $seenGroups[mb_strtolower($name)] = $name;
        $containers = [];
        foreach (is_array($group['containers'] ?? null) ? array_slice($group['containers'], 0, 500) : [] as $container) {
            if (!is_string($container) || $container === '' || strlen($container) > 128 || isset($seenContainers[$container])) {
                continue;
            }
            $seenContainers[$container] = true;
            $containers[] = $container;
        }
        $entry = ['name' => $name, 'containers' => $containers];
        if (aurora_group_icon_valid($group['icon'] ?? null)) {
            $entry['icon'] = $group['icon'];
        }
        if (is_string($group['parent'] ?? null)) {
            $entry['parent'] = trim(mb_substr($group['parent'], 0, 60));
        }
        $clean[] = $entry;
    }

    // Parents: resolved to the group's own spelling once every name is known.
    foreach ($clean as $index => $entry) {
        if (!isset($entry['parent'])) {
            continue;
        }
        $parent = $seenGroups[mb_strtolower($entry['parent'])] ?? null;
        if ($parent === null || $parent === $entry['name']) {
            unset($clean[$index]['parent']);
        } else {
            $clean[$index]['parent'] = $parent;
        }
    }
    foreach (array_keys($clean) as $index) {
        if (!aurora_group_chain_fits($clean, $clean[$index]['name'])) {
            unset($clean[$index]['parent']);
        }
    }
    return $clean;
}

/**
 * Whether the chain of parents above the group named $name ends at a top-level group without a
 * loop and within AURORA_GROUP_LEVELS levels.
 */
function aurora_group_chain_fits(array $groups, string $name): bool
{
    $parents = array_column($groups, 'parent', 'name');
    $levels = 1;
    for ($step = $parents[$name] ?? null; $step !== null; $step = $parents[$step] ?? null) {
        $levels++;
        if ($step === $name || $levels > AURORA_GROUP_LEVELS) {
            return false;
        }
    }
    return true;
}
