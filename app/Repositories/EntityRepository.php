<?php
declare(strict_types=1);

namespace App\Repositories;

use App\Core\Database;

/**
 * The only place that reads and writes synced entities (projects, items, clients, categories) of one user.
 * To add a field or an entity: edit SCHEMA and database/schema.sql, then reinstall (php bin/console db:install --fresh).
 * Field names are the client's; COLUMNS maps the few that differ from the snake_case columns.
 */
final class EntityRepository
{
    /** entity => [table, [field => default]] */
    public const SCHEMA = [
        'project' => ['projects', ['name' => '', 'cid' => '', 'phase' => 0, 'due' => '', 'shared' => false]],
        'item' => ['items', ['title' => '', 'kind' => 'general', 'date' => '', 'time' => '', 'pid' => '', 'cid' => '', 'done' => false, 'type' => 'task',
            'cancelled' => false, 'days' => '', 'end_time' => '', 'until_date' => '', 'skip' => [], 'after_id' => '', 'shared' => false]],
        'client' => ['clients', ['name' => '', 'phone' => '', 'email' => '', 'notes' => []]],
        'category' => ['categories', ['label' => '', 'color' => '', 'colorClass' => '', 'icon' => '']],
    ];
    private const COLUMNS = ['colorClass' => 'color_class'];
    private const INTERNAL = ['user_id', 'client_ts', 'updated_ms'];

    public function __construct(private readonly int $userId)
    {
    }

    public static function supports(string $type): bool
    {
        return isset(self::SCHEMA[$type]);
    }

    public static function nowMs(): int
    {
        return (int) (microtime(true) * 1000);
    }

    /** Locks the row inside a transaction. Includes client_ts and is_deleted. */
    public function find(string $type, string $id): ?array
    {
        $row = Database::table(self::SCHEMA[$type][0])->where('user_id', $this->userId)->where('id', $id)->lockForUpdate()->first();
        return $row ? self::hydrate($type, (array) $row) + ['client_ts' => (int) $row->client_ts] : null;
    }

    /** Fields missing from $payload keep their stored value, so partial updates are safe. */
    public function save(string $type, string $id, array $payload, int $editedAt): void
    {
        [$table, $defaults] = self::SCHEMA[$type];
        $data = array_merge($defaults, $this->find($type, $id) ?? [], $payload);
        $row = ['id' => $id, 'user_id' => $this->userId];
        foreach ($defaults as $field => $default) {
            $value = $data[$field] ?? $default;
            $row[self::COLUMNS[$field] ?? $field] = match (true) {
                is_array($default) => json_encode(is_array($value) ? $value : [], JSON_UNESCAPED_UNICODE),
                is_bool($default) => $value ? 1 : 0,
                is_int($default) => (int) $value,
                default => is_scalar($value) ? (string) $value : $default,
            };
        }
        $row += ['client_ts' => $editedAt, 'updated_ms' => self::nowMs(), 'is_deleted' => 0];
        Database::table($table)->upsert([$row], ['id', 'user_id'], array_values(array_diff(array_keys($row), ['id', 'user_id'])));
    }

    public function delete(string $type, string $id, int $editedAt): void
    {
        Database::table(self::SCHEMA[$type][0])->where('user_id', $this->userId)->where('id', $id)
            ->update(['is_deleted' => 1, 'client_ts' => $editedAt, 'updated_ms' => self::nowMs()]);
    }

    /** Every entity changed since $sinceMs (server time), keyed by table name. */
    public function changedSince(int $sinceMs): array
    {
        $result = [];
        foreach (self::SCHEMA as $type => [$table]) {
            // One second of overlap: re-applying a row on the client is harmless.
            $q = Database::table($table)->where('user_id', $this->userId);
            if ($sinceMs > 0) {
                $q->where('updated_ms', '>=', $sinceMs - 1000);
            }
            $result[$table] = $q->get()->map(fn ($row): array => self::hydrate($type, (array) $row))->all();
        }
        return $result;
    }

    /**
     * What other members shared: their shared projects and items, plus the name and
     * phone (never e-mail or notes) of the parties those rows point to.
     *
     * @param list<int> $ownerIds
     */
    public static function sharedBy(array $ownerIds): array
    {
        $result = ['projects' => [], 'items' => [], 'clients' => []];
        if ($ownerIds === []) {
            return $result;
        }
        $parties = [];
        foreach (['project' => 'projects', 'item' => 'items'] as $type => $table) {
            $rows = Database::table($table)->whereIn('user_id', $ownerIds)->where('shared', 1)->where('is_deleted', 0)->get();
            foreach ($rows as $row) {
                $owner = (int) $row->user_id;
                if ((string) $row->cid !== '') {
                    $parties[$owner . ':' . $row->cid] = [$owner, (string) $row->cid];
                }
                $result[$table][] = self::hydrate($type, (array) $row) + ['owner' => $owner];
            }
        }
        foreach ($parties as [$owner, $id]) {
            $client = Database::table('clients')->where('user_id', $owner)->where('id', $id)->where('is_deleted', 0)->first(['id', 'name', 'phone']);
            if ($client) {
                $result['clients'][] = (array) $client + ['owner' => $owner];
            }
        }
        return $result;
    }

    /** Stops sharing every row of these users (leaving a space exposes nothing later). */
    public static function unshareAll(array $userIds): void
    {
        foreach (['projects', 'items'] as $table) {
            Database::table($table)->whereIn('user_id', $userIds)->where('shared', 1)->update(['shared' => 0, 'updated_ms' => self::nowMs()]);
        }
    }

    private static function hydrate(string $type, array $row): array
    {
        foreach (self::INTERNAL as $column) {
            unset($row[$column]);
        }
        foreach (self::COLUMNS as $field => $column) {
            if (array_key_exists($column, $row)) {
                $row[$field] = $row[$column];
                unset($row[$column]);
            }
        }
        foreach (self::SCHEMA[$type][1] as $field => $default) {
            if (!array_key_exists($field, $row)) {
                continue;
            }
            $row[$field] = match (true) {
                is_array($default) => is_string($row[$field]) && $row[$field] !== '' ? (json_decode($row[$field], true) ?: []) : [],
                is_bool($default) => (bool) $row[$field],
                is_int($default) => (int) $row[$field],
                default => (string) $row[$field],
            };
        }
        $row['is_deleted'] = (int) ($row['is_deleted'] ?? 0);
        return $row;
    }
}
