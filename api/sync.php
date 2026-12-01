<?php
/**
 * Studio Planner - Offline-First Sync Engine & Conflict Detection
 * Endpoint: /api/sync
 */

declare(strict_types=1);

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/middleware.php';
require_once __DIR__ . '/services/SyncService.php';
require_once __DIR__ . '/authorization.php';
require_once __DIR__ . '/repositories/EntityRepository.php';
require_once __DIR__ . '/services/SpaceService.php';

$pdo = get_db_connection();
$user = require_auth($pdo);
require_permission($user, 'sync.use');
$userId = (int)$user['id'];

require_request_method('POST');
require_json_request(5 * 1024 * 1024);
require_csrf();

$input = get_json_input();
$lastSyncTimestamp = (int)($input['last_sync_timestamp'] ?? 0);
$changes = is_array($input['changes'] ?? null) ? $input['changes'] : [];
SyncService::validateBatch($changes);

// Sort client changes by client_timestamp ascending
usort($changes, fn (array $a, array $b): int => ($a['client_timestamp'] ?? 0) <=> ($b['client_timestamp'] ?? 0));

$repository = new EntityRepository($pdo, $userId);
$spaces = new SpaceService($pdo);
$rejected = [];
$appliedCount = 0;
$conflicts = [];
$nowMs = (int)(microtime(true) * 1000);

// The batch is all-or-nothing: a failure keeps the whole queue on the client for retry.
$pdo->beginTransaction();

foreach ($changes as $change) {
    $entityType  = (string)$change['entity_type'];
    $entityId    = (string)$change['entity_id'];
    $action      = (string)$change['action'];
    $operationId = (string)($change['operation_id'] ?? '') ?: null;
    $source      = ($change['source'] ?? '') === 'offline' ? 'offline' : 'online';
    $payload     = is_array($change['payload'] ?? null) ? $change['payload'] : [];
    // A device clock running ahead must not win every future conflict.
    $editedAt    = min((int)($change['client_timestamp'] ?? $nowMs), $nowMs);

    // Idempotency: a retried network request must not apply the same operation twice.
    if ($operationId !== null) {
        $duplicate = $pdo->prepare('SELECT id FROM change_log WHERE user_id = ? AND operation_id = ? LIMIT 1');
        $duplicate->execute([$userId, $operationId]);
        if ($duplicate->fetch()) {
            continue;
        }
    }

    if ($entityType === 'setting') {
        $value = is_string($payload['value'] ?? null) ? $payload['value'] : json_encode($payload['value'] ?? '');
        $pdo->prepare('INSERT INTO user_settings (user_id, setting_key, setting_value) VALUES (?, ?, ?)
            ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)')->execute([$userId, $entityId, $value]);
        log_change($pdo, $userId, 'setting', $entityId, 'update', $source, ['value' => $value], $editedAt, 'applied', null, $operationId);
        $appliedCount++;
        continue;
    }

    // A row another member shared: edit it in place, within what the role allows.
    // Rejected edits create no conflict; the client simply receives the current row again.
    $ownerId = (int)($payload['owner'] ?? 0);
    unset($payload['owner']);
    if ($ownerId > 0 && $ownerId !== $userId) {
        $target = new EntityRepository($pdo, $ownerId);
        $row = in_array($entityType, ['project', 'item'], true) ? $target->find($entityType, $entityId) : null;
        if (
            $action !== 'update' || $row === null || !empty($row['is_deleted']) || empty($row['shared'])
            || (int)$row['client_ts'] > $editedAt || !$spaces->canEdit($userId, $ownerId)
        ) {
            $rejected[] = ['entity_type' => $entityType, 'entity_id' => $entityId];
            continue;
        }
        $payload = SpaceService::editableFields($payload);
        $target->save($entityType, $entityId, $payload, $editedAt);
        log_change($pdo, $userId, $entityType, $entityId, $action, $source, $payload, $editedAt, 'applied', null, $operationId);
        $appliedCount++;
        continue;
    }

    $existing = $repository->find($entityType, $entityId);
    $isDeleted = $existing !== null && !empty($existing['is_deleted']);
    $isNewerOnServer = $existing !== null && (int)$existing['client_ts'] > $editedAt;

    $conflict = match (true) {
        $action === 'update' && ($existing === null || $isDeleted)
            => ['update_on_deleted', 'تم تعديل هذا العنصر بينما تم حذفه من الخادم.', ['is_deleted' => 1]],
        $action === 'update' && $isNewerOnServer
            => ['stale_update', 'توجد على الخادم نسخة أحدث من هذا التعديل.', $existing],
        $action === 'delete' && !$isDeleted && $isNewerOnServer
            => ['delete_on_modified', 'تم حذف هذا العنصر ولكن أُجري عليه تعديل أحدث على الخادم.', $existing],
        default => null,
    };

    if ($conflict !== null) {
        $details = [
            'conflict_type'    => $conflict[0],
            'message'          => $conflict[1],
            'client_payload'   => $payload,
            'server_payload'   => $conflict[2],
            'client_timestamp' => $editedAt,
            'server_timestamp' => $nowMs,
        ];
        $logId = log_change($pdo, $userId, $entityType, $entityId, $action, $source, $payload, $editedAt, 'conflict', $details, $operationId);
        $conflicts[] = ['conflict_id' => $logId, 'entity_type' => $entityType, 'entity_id' => $entityId, 'action' => $action] + $details;
        continue;
    }

    if ($action === 'delete') {
        $repository->delete($entityType, $entityId, $editedAt);
    } else {
        $repository->save($entityType, $entityId, $payload, $editedAt);
    }

    log_change($pdo, $userId, $entityType, $entityId, $action, $source, $payload, $editedAt, 'applied', null, $operationId);
    $appliedCount++;
}

$pdo->commit();

$serverChanges = $repository->changedSince($lastSyncTimestamp);

// Sent in full every time, so unsharing, deletion and removal need no tombstones.
$serverChanges['family'] = $spaces->familyData($userId, $repository);

$stmt = $pdo->prepare('SELECT setting_key, setting_value FROM user_settings WHERE user_id = ?');
$stmt->execute([$userId]);
$serverChanges['settings'] = $stmt->fetchAll(PDO::FETCH_KEY_PAIR);

// Also fetch any existing unresolved conflicts from change_log
$stmtConflicts = $pdo->prepare("
    SELECT id AS conflict_id, entity_type, entity_id, action, conflict_details, client_timestamp, UNIX_TIMESTAMP(server_timestamp)*1000 AS server_timestamp_ms
    FROM change_log 
    WHERE user_id = ? AND status = 'conflict'
    ORDER BY id DESC LIMIT 50
");
$stmtConflicts->execute([$userId]);
$existingConflictRows = $stmtConflicts->fetchAll();
$allConflicts = $conflicts;
$existingIds = array_column($conflicts, 'conflict_id');
foreach ($existingConflictRows as $row) {
    if (!in_array($row['conflict_id'], $existingIds)) {
        $details = $row['conflict_details'] ? json_decode($row['conflict_details'], true) : [];
        $allConflicts[] = array_merge([
            'conflict_id'     => (int)$row['conflict_id'],
            'entity_type'     => $row['entity_type'],
            'entity_id'       => $row['entity_id'],
            'action'          => $row['action'],
            'client_timestamp'=> (int)$row['client_timestamp']
        ], $details);
    }
}

json_response([
    'success'          => true,
    'rejected'         => $rejected,
    'server_timestamp' => $nowMs,
    'applied_count'    => $appliedCount,
    'conflicts'        => $allConflicts,
    'server_changes'   => $serverChanges
]);
