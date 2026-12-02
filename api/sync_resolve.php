<?php
/**
 * Studio Planner - Conflict Resolution Handler
 * Endpoint: /api/sync/resolve
 */

declare(strict_types=1);

require_once __DIR__ . '/lang.php';

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/middleware.php';
require_once __DIR__ . '/authorization.php';
require_once __DIR__ . '/repositories/EntityRepository.php';

$pdo = get_db_connection();
$user = require_auth($pdo);
require_permission($user, 'sync.use');
$userId = (int)$user['id'];

require_request_method('POST');
require_json_request();
require_csrf();

$input = get_json_input();
$conflictId = (int)($input['conflict_id'] ?? 0);
$resolution = $input['resolution'] ?? '';

if (!$conflictId || !in_array($resolution, ['keep_local', 'keep_server', 'keep_both'], true)) {
    json_response(['success' => false, 'error' => __('resolve.invalid')], 400);
}

$nowMs = (int)(microtime(true) * 1000);
$pdo->beginTransaction();

$stmt = $pdo->prepare('SELECT * FROM change_log WHERE id = ? AND user_id = ? AND status = "conflict" FOR UPDATE');
$stmt->execute([$conflictId, $userId]);
$record = $stmt->fetch();

if (!$record) {
    json_response(['success' => false, 'error' => __('resolve.not_found')], 404);
}

// What to apply comes from the stored record, never from the request.
$type    = (string)$record['entity_type'];
$id      = (string)$record['entity_id'];
$payload = json_decode((string)$record['payload'], true) ?: [];
$repository = new EntityRepository($pdo, $userId);

if (EntityRepository::supports($type) && $resolution === 'keep_local') {
    if ($record['action'] === 'delete') {
        $repository->delete($type, $id, $nowMs);
    } else {
        $repository->save($type, $id, $payload, $nowMs);
    }
} elseif (EntityRepository::supports($type) && $resolution === 'keep_both' && $record['action'] !== 'delete') {
    $copy = array_merge($repository->find($type, $id) ?? [], $payload);
    $titleField = match ($type) { 'item' => 'title', 'category' => 'label', default => 'name' };
    $copy[$titleField] = ($copy[$titleField] ?? '') . __('resolve.copy_suffix');
    $repository->save($type, bin2hex(random_bytes(4)), $copy, $nowMs);
}

// Mark conflict as resolved in change_log
$stmtResolve = $pdo->prepare('
    UPDATE change_log 
    SET status = "resolved",
        conflict_details = JSON_SET(COALESCE(conflict_details, "{}"), "$.resolved_at", ?, "$.resolution", ?)
    WHERE id = ? AND user_id = ?
');
$stmtResolve->execute([$nowMs, $resolution, $conflictId, $userId]);
$pdo->commit();

json_response([
    'success' => true,
    'message' => __('resolve.ok'),
    'resolution' => $resolution,
    'conflict_id' => $conflictId
]);
