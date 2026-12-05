<?php
declare(strict_types=1);

namespace App\Repositories;

use App\Core\Database;

/** The audit trail of synced changes, including conflicts waiting for the user. */
final class ChangeLogRepository
{
    public function hasOperation(int $userId, string $operationId): bool
    {
        return Database::table('change_log')->where('user_id', $userId)->where('operation_id', $operationId)->exists();
    }

    public function add(int $userId, string $type, string $id, string $action, string $source, ?array $payload, int $clientTs,
        string $status = 'applied', ?array $details = null, ?string $operationId = null): int
    {
        return (int) Database::table('change_log')->insertGetId([
            'user_id' => $userId, 'entity_type' => $type, 'entity_id' => $id, 'action' => $action,
            'source' => $source === 'offline' ? 'offline' : 'online',
            'payload' => $payload !== null ? json_encode($payload, JSON_UNESCAPED_UNICODE) : null,
            'client_timestamp' => $clientTs, 'server_ts' => EntityRepository::nowMs(), 'status' => $status,
            'conflict_details' => $details !== null ? json_encode($details, JSON_UNESCAPED_UNICODE) : null,
            'operation_id' => $operationId,
        ]);
    }

    /** The newest unresolved conflicts, in the shape the client shows. */
    public function conflicts(int $userId, int $limit = 50): array
    {
        return Database::table('change_log')->where('user_id', $userId)->where('status', 'conflict')->orderByDesc('id')->limit($limit)->get()
            ->map(fn ($r): array => [
                'conflict_id' => (int) $r->id, 'entity_type' => $r->entity_type, 'entity_id' => $r->entity_id,
                'action' => $r->action, 'client_timestamp' => (int) $r->client_timestamp,
            ] + (json_decode((string) $r->conflict_details, true) ?: []))->all();
    }

    /** Locks an open conflict of this user. */
    public function openConflict(int $userId, int $id): ?array
    {
        $row = Database::table('change_log')->where('id', $id)->where('user_id', $userId)->where('status', 'conflict')->lockForUpdate()->first();
        if (!$row) {
            return null;
        }
        $row = (array) $row;
        $row['payload'] = json_decode((string) $row['payload'], true) ?: [];
        $row['conflict_details'] = json_decode((string) $row['conflict_details'], true) ?: [];
        return $row;
    }

    public function resolve(int $id, array $details): void
    {
        Database::table('change_log')->where('id', $id)->update(['status' => 'resolved', 'conflict_details' => json_encode($details, JSON_UNESCAPED_UNICODE)]);
    }

    /** @param array{source?:string,entity_type?:string,status?:string} $filters */
    public function page(int $userId, array $filters, int $limit, int $offset): array
    {
        $q = Database::table('change_log')->where('user_id', $userId);
        foreach ($filters as $column => $value) {
            $q->where($column, $value);
        }
        return $q->orderByDesc('id')->limit($limit)->offset($offset)->get()->map(fn ($r): array => [
            'id' => (int) $r->id, 'entity_type' => $r->entity_type, 'entity_id' => $r->entity_id, 'action' => $r->action,
            'source' => $r->source, 'payload' => $r->payload ? json_decode((string) $r->payload, true) : null,
            'client_timestamp' => (int) $r->client_timestamp, 'server_timestamp' => (int) $r->server_ts, 'status' => $r->status,
            'conflict_details' => $r->conflict_details ? json_decode((string) $r->conflict_details, true) : null,
        ])->all();
    }

    /** @return array{total:int,online:int,offline:int,conflict:int} */
    public function metrics(int $userId): array
    {
        $count = fn (?string $column = null, ?string $value = null): int => (int) Database::table('change_log')->where('user_id', $userId)
            ->when($column !== null, fn ($q) => $q->where($column, $value))->count();
        return ['total' => $count(), 'online' => $count('source', 'online'), 'offline' => $count('source', 'offline'), 'conflict' => $count('status', 'conflict')];
    }
}
