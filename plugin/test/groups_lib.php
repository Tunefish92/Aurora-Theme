<?php
// Checks GroupsLib.php: how stored groups are cleaned, and which groups inside groups (#47) are
// kept: a parent must name another group, make no loop and stay within three levels; a group
// whose parent is not kept goes to the top level and keeps its containers.
//
// Usage: php plugin/test/groups_lib.php   (exits with 1 on a failure)

require __DIR__ . '/../src/include/GroupsLib.php';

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
 * The parents of cleaned groups by name ('' for a top-level group).
 */
function parents(array $groups): array
{
    $parents = [];
    foreach ($groups as $group) {
        $parents[$group['name']] = $group['parent'] ?? '';
    }
    return $parents;
}

// Old files without parents stay as they were.
$old = [['name' => 'Media', 'containers' => ['fixture-app-1'], 'icon' => 'fa-film'], ['name' => 'Tools', 'containers' => ['fixture-app-2']]];
check('groups without parents are unchanged', tft_clean_groups($old) === $old);

// Three levels are kept, in any order of the list; the parent takes the group's own spelling.
$nested = tft_clean_groups([
    ['name' => 'Films', 'containers' => ['fixture-app-2'], 'parent' => 'media'],
    ['name' => 'Media', 'containers' => ['fixture-app-1']],
    ['name' => 'Old films', 'containers' => [], 'parent' => 'Films'],
]);
check('three levels are kept', parents($nested) === ['Films' => 'Media', 'Media' => '', 'Old films' => 'Films']);
check('members stay with their group', $nested[0]['containers'] === ['fixture-app-2']);

// A fourth level goes to the top level.
$deep = tft_clean_groups([
    ['name' => 'A', 'containers' => []],
    ['name' => 'B', 'containers' => [], 'parent' => 'A'],
    ['name' => 'C', 'containers' => [], 'parent' => 'B'],
    ['name' => 'D', 'containers' => ['fixture-app-4'], 'parent' => 'C'],
]);
check('a fourth level goes to the top', parents($deep) === ['A' => '', 'B' => 'A', 'C' => 'B', 'D' => '']);
check('the moved group keeps its containers', $deep[3]['containers'] === ['fixture-app-4']);

// Loops, itself, unknown names and non-text parents.
$loop = parents(tft_clean_groups([
    ['name' => 'A', 'containers' => [], 'parent' => 'B'],
    ['name' => 'B', 'containers' => [], 'parent' => 'A'],
]));
check('a loop is broken and both stay', count($loop) === 2 && in_array('', $loop, true));
check('a group cannot sit in itself', parents(tft_clean_groups([['name' => 'A', 'containers' => [], 'parent' => 'a']])) === ['A' => '']);
check('an unknown parent is dropped', parents(tft_clean_groups([['name' => 'A', 'containers' => [], 'parent' => 'Gone']])) === ['A' => '']);
check('a parent that is not text is dropped', !isset(tft_clean_groups([['name' => 'A', 'containers' => [], 'parent' => ['B']]])[0]['parent']));
check('an empty parent is dropped', !isset(tft_clean_groups([['name' => 'A', 'containers' => [], 'parent' => '']])[0]['parent']));

// What was cleaned before still is.
$messy = tft_clean_groups([
    ['name' => '  Media ', 'containers' => ['fixture-app-1', 'fixture-app-1', 3, '']],
    ['name' => 'media', 'containers' => ['fixture-app-2']],
    ['name' => 'Tools', 'containers' => ['fixture-app-1', 'fixture-app-3'], 'icon' => 'javascript:alert(1)'],
    'not a group',
]);
check('names are trimmed and unique', array_column($messy, 'name') === ['Media', 'Tools']);
check('a container is in one group only', $messy[1]['containers'] === ['fixture-app-3']);
check('a bad icon is dropped', !isset($messy[1]['icon']));
check('not a list gives no groups', tft_clean_groups('Media') === []);

echo $failures ? "$failures failed\n" : "all passed\n";
exit($failures ? 1 : 0);
