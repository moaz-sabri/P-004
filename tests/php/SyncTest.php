<?php
// Sync rules, and a full round trip on SQLite in memory.
declare(strict_types=1);

use App\Core\{HttpException, Migrator};
use App\Repositories\{EntityRepository, UserRepository};
use App\Services\{SpaceService, SyncService};

$user = function (string $name): array {
    Migrator::run();
    // Accounts come from TAM; the first one becomes admin, so tests pin the plain role.
    $users = new UserRepository();
    $id = $users->createFromTam('test-' . $name . '-' . bin2hex(random_bytes(3)), $name, 'user');
    $users->setRole($id, 'user');
    return (array) (new UserRepository())->find($id);
};
$change = fn (string $id, string $action, array $payload, int $ts, string $op): array =>
    ['entity_type' => 'item', 'entity_id' => $id, 'action' => $action, 'payload' => $payload, 'client_timestamp' => $ts, 'operation_id' => $op];

return [
    'ids are limited to a safe alphabet' => function (): void {
        assert_true(SyncService::isValidId('a1b2c3d4'));
        assert_same(false, SyncService::isValidId('x" onmouseover="y'));
    },
    'an invalid batch is refused' => function (): void {
        SyncService::validateBatch([['entity_type' => 'project', 'entity_id' => 'p-1', 'action' => 'create', 'operation_id' => 'operation-1']]);
        assert_throws(fn () => SyncService::validateBatch([['entity_type' => 'nope', 'entity_id' => 'x', 'action' => 'create']]), HttpException::class);
        assert_throws(fn () => SyncService::validateBatch([['entity_type' => 'item', 'entity_id' => 'x', 'action' => 'drop']]), HttpException::class);
    },
    'only owners change private links of shared rows' => function (): void {
        assert_same(['title' => 't'], SpaceService::editableFields(['title' => 't', 'cid' => 'c', 'shared' => true, 'owner' => 3]));
    },
    'changes apply once, and an older edit becomes a conflict' => function () use ($user, $change): void {
        $u = $user('sara');
        $sync = new SyncService();
        $now = EntityRepository::nowMs();
        $r = $sync->sync($u, ['changes' => [$change('i1', 'create', ['title' => 'A', 'date' => '2026-03-10'], $now - 5000, 'op-000001')]]);
        assert_same(1, $r['applied_count']);
        assert_same('A', $r['server_changes']['items'][0]['title']);
        assert_same(false, $r['server_changes']['items'][0]['done']);

        $again = $sync->sync($u, ['changes' => [$change('i1', 'create', ['title' => 'A'], $now - 5000, 'op-000001')]]);
        assert_same(0, $again['applied_count'], 'a retried operation is ignored');

        $sync->sync($u, ['changes' => [$change('i1', 'update', ['title' => 'B'], $now - 1000, 'op-000002')]]);
        $old = $sync->sync($u, ['changes' => [$change('i1', 'update', ['title' => 'C'], $now - 3000, 'op-000003')]]);
        assert_same('stale_update', $old['conflicts'][0]['conflict_type']);

        $sync->resolve($u, $old['conflicts'][0]['conflict_id'], 'keep_local');
        $items = (new EntityRepository($u['id']))->changedSince(0)['items'];
        assert_same('C', $items[0]['title']);
        assert_same([], $sync->sync($u, [])['conflicts']);
    },
    'settings sync as key and value' => function () use ($user): void {
        $u = $user('omar');
        (new SyncService())->sync($u, ['changes' => [['entity_type' => 'setting', 'entity_id' => 'theme', 'action' => 'update', 'payload' => ['value' => 'dark']]]]);
        assert_same('dark', (new SyncService())->sync($u, [])['server_changes']['settings']['theme']);
    },
    'family members see what is shared, viewers cannot edit it' => function () use ($user, $change): void {
        $a = $user('owner1');
        $b = $user('member1');
        $spaces = new SpaceService();
        $code = $spaces->act($a['id'], ['action' => 'create', 'name' => 'Home'], '127.0.0.1')['invite_code'];
        $spaces->act($b['id'], ['action' => 'join', 'code' => $code], '127.0.0.1');
        $now = EntityRepository::nowMs();
        (new SyncService())->sync($a, ['changes' => [$change('s1', 'create', ['title' => 'Shared', 'shared' => true], $now - 1000, 'op-000010')]]);
        $family = (new SyncService())->sync($b, [])['server_changes']['family'];
        assert_same('Shared', $family['items'][0]['title']);

        $spaces->act($a['id'], ['action' => 'set_role', 'user_id' => $b['id'], 'role' => 'viewer'], '127.0.0.1');
        $r = (new SyncService())->sync($b, ['changes' => [$change('s1', 'update', ['title' => 'X', 'owner' => $a['id']], $now, 'op-000011')]]);
        assert_same(1, count($r['rejected']));
    },
];
