<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\{Database, HttpException, Lang};
use App\Repositories\{ChangeLogRepository, EntityRepository, SettingsRepository};

/**
 * Offline-first sync. The client sends its queued changes; the server applies them in client order
 * (all or nothing), records conflicts instead of overwriting newer data, and returns what changed since.
 */
final class SyncService
{
    public const TYPES = ['project', 'item', 'client', 'category', 'setting'];
    public const ACTIONS = ['create', 'update', 'delete'];
    public const RESOLUTIONS = ['keep_local', 'keep_server', 'keep_both'];
    private const MAX_CHANGES = 500;

    public function __construct(
        private readonly ChangeLogRepository $log = new ChangeLogRepository(),
        private readonly SettingsRepository $settings = new SettingsRepository(),
        private readonly SpaceService $spaces = new SpaceService(),
    ) {
    }

    /** Ids are rendered into HTML attributes by the client, so keep them to a safe alphabet. */
    public static function isValidId(mixed $id): bool
    {
        return (is_string($id) || is_int($id)) && preg_match('/^[A-Za-z0-9_-]{1,64}$/', (string) $id) === 1;
    }

    public static function validateBatch(array $changes): void
    {
        if (count($changes) > self::MAX_CHANGES) {
            throw new HttpException('too_large', 413, Lang::t('sync.too_many'));
        }
        foreach ($changes as $index => $change) {
            if (!is_array($change)) {
                throw new HttpException('invalid_input', 400, Lang::t('sync.op_invalid', ['index' => $index]));
            }
            if (!in_array($change['entity_type'] ?? '', self::TYPES, true)) {
                throw new HttpException('invalid_input', 400, Lang::t('sync.entity_invalid', ['index' => $index]));
            }
            if (!self::isValidId($change['entity_id'] ?? null) || !in_array($change['action'] ?? '', self::ACTIONS, true)) {
                throw new HttpException('invalid_input', 400, Lang::t('sync.payload_invalid', ['index' => $index]));
            }
            $op = (string) ($change['operation_id'] ?? '');
            if ($op !== '' && preg_match('/^[A-Za-z0-9_-]{8,64}$/', $op) !== 1) {
                throw new HttpException('invalid_input', 400, Lang::t('sync.id_invalid', ['index' => $index]));
            }
        }
    }

    public function sync(array $user, array $input): array
    {
        AccessPolicy::require($user, 'sync.use');
        $userId = $user['id'];
        $changes = is_array($input['changes'] ?? null) ? $input['changes'] : [];
        self::validateBatch($changes);
        usort($changes, fn (array $a, array $b): int => ($a['client_timestamp'] ?? 0) <=> ($b['client_timestamp'] ?? 0));

        $now = EntityRepository::nowMs();
        $result = Database::transaction(function () use ($userId, $changes, $now): array {
            $repository = new EntityRepository($userId);
            $out = ['applied' => 0, 'conflicts' => [], 'rejected' => []];
            foreach ($changes as $change) {
                $this->apply($userId, $repository, $change, $now, $out);
            }
            return $out;
        });

        $server = (new EntityRepository($userId))->changedSince((int) ($input['last_sync_timestamp'] ?? 0));
        // Sent in full every time, so unsharing, deletion and removal need no tombstones.
        $server['family'] = $this->spaces->familyData($userId);
        $server['settings'] = $this->settings->all($userId);

        $known = array_column($result['conflicts'], 'conflict_id');
        $conflicts = $result['conflicts'];
        foreach ($this->log->conflicts($userId) as $c) {
            if (!in_array($c['conflict_id'], $known, true)) {
                $conflicts[] = $c;
            }
        }
        return [
            'rejected' => $result['rejected'],
            'server_timestamp' => $now,
            'applied_count' => $result['applied'],
            'conflicts' => $conflicts,
            'server_changes' => $server,
        ];
    }

    public function resolve(array $user, int $conflictId, string $resolution): array
    {
        AccessPolicy::require($user, 'sync.use');
        if ($conflictId <= 0 || !in_array($resolution, self::RESOLUTIONS, true)) {
            throw new HttpException('invalid_input', 400, Lang::t('resolve.invalid'));
        }
        $userId = $user['id'];
        Database::transaction(function () use ($userId, $conflictId, $resolution): void {
            $record = $this->log->openConflict($userId, $conflictId);
            if ($record === null) {
                throw new HttpException('not_found', 404, Lang::t('resolve.not_found'));
            }
            // What to apply comes from the stored record, never from the request.
            $type = (string) $record['entity_type'];
            $id = (string) $record['entity_id'];
            $payload = $record['payload'];
            $repository = new EntityRepository($userId);
            $now = EntityRepository::nowMs();
            if (EntityRepository::supports($type) && $resolution === 'keep_local') {
                $record['action'] === 'delete' ? $repository->delete($type, $id, $now) : $repository->save($type, $id, $payload, $now);
            } elseif (EntityRepository::supports($type) && $resolution === 'keep_both' && $record['action'] !== 'delete') {
                $copy = array_merge($repository->find($type, $id) ?? [], $payload);
                $title = match ($type) { 'item' => 'title', 'category' => 'label', default => 'name' };
                $copy[$title] = ($copy[$title] ?? '') . Lang::t('resolve.copy_suffix');
                $repository->save($type, bin2hex(random_bytes(4)), $copy, $now);
            }
            $this->log->resolve($conflictId, $record['conflict_details'] + ['resolved_at' => $now, 'resolution' => $resolution]);
        });
        return ['resolution' => $resolution, 'conflict_id' => $conflictId, 'message' => Lang::t('resolve.ok')];
    }

    private function apply(int $userId, EntityRepository $repository, array $change, int $now, array &$out): void
    {
        $type = (string) $change['entity_type'];
        $id = (string) $change['entity_id'];
        $action = (string) $change['action'];
        $op = (string) ($change['operation_id'] ?? '') ?: null;
        $source = ($change['source'] ?? '') === 'offline' ? 'offline' : 'online';
        $payload = is_array($change['payload'] ?? null) ? $change['payload'] : [];
        // A device clock running ahead must not win every future conflict.
        $editedAt = min((int) ($change['client_timestamp'] ?? $now), $now);

        // Idempotency: a retried request must not apply the same operation twice.
        if ($op !== null && $this->log->hasOperation($userId, $op)) {
            return;
        }

        if ($type === 'setting') {
            $value = is_string($payload['value'] ?? null) ? $payload['value'] : (string) json_encode($payload['value'] ?? '');
            $this->settings->set($userId, $id, $value);
            $this->log->add($userId, 'setting', $id, 'update', $source, ['value' => $value], $editedAt, 'applied', null, $op);
            $out['applied']++;
            return;
        }

        // A row another member shared: edited in place, within what the role allows.
        // Rejected edits create no conflict; the client simply receives the current row again.
        $ownerId = (int) ($payload['owner'] ?? 0);
        unset($payload['owner']);
        if ($ownerId > 0 && $ownerId !== $userId) {
            $target = new EntityRepository($ownerId);
            $row = in_array($type, ['project', 'item'], true) ? $target->find($type, $id) : null;
            if ($action !== 'update' || $row === null || $row['is_deleted'] || empty($row['shared'])
                || $row['client_ts'] > $editedAt || !$this->spaces->canEdit($userId, $ownerId)) {
                $out['rejected'][] = ['entity_type' => $type, 'entity_id' => $id];
                return;
            }
            $payload = SpaceService::editableFields($payload);
            $target->save($type, $id, $payload, $editedAt);
            $this->log->add($userId, $type, $id, $action, $source, $payload, $editedAt, 'applied', null, $op);
            $out['applied']++;
            return;
        }

        $existing = $repository->find($type, $id);
        $deleted = $existing !== null && $existing['is_deleted'];
        $newerOnServer = $existing !== null && $existing['client_ts'] > $editedAt;
        $conflict = match (true) {
            $action === 'update' && ($existing === null || $deleted) => ['update_on_deleted', Lang::t('sync.update_on_deleted'), ['is_deleted' => 1]],
            $action === 'update' && $newerOnServer => ['stale_update', Lang::t('sync.stale_update'), $existing],
            $action === 'delete' && !$deleted && $newerOnServer => ['delete_on_modified', Lang::t('sync.delete_on_modified'), $existing],
            default => null,
        };
        if ($conflict !== null) {
            $details = [
                'conflict_type' => $conflict[0], 'message' => $conflict[1], 'client_payload' => $payload,
                'server_payload' => $conflict[2], 'client_timestamp' => $editedAt, 'server_timestamp' => $now,
            ];
            $logId = $this->log->add($userId, $type, $id, $action, $source, $payload, $editedAt, 'conflict', $details, $op);
            $out['conflicts'][] = ['conflict_id' => $logId, 'entity_type' => $type, 'entity_id' => $id, 'action' => $action] + $details;
            return;
        }
        $action === 'delete' ? $repository->delete($type, $id, $editedAt) : $repository->save($type, $id, $payload, $editedAt);
        $this->log->add($userId, $type, $id, $action, $source, $payload, $editedAt, 'applied', null, $op);
        $out['applied']++;
    }
}
