<?php

declare(strict_types=1);

/**
 * The only place that reads and writes synced entities.
 * To add a field or an entity, edit SCHEMA (and docker/mysql/init.sql).
 */
final class EntityRepository
{
    /** entity => [table, [column => default]] */
    private const SCHEMA = [
        'project' => ['projects', ['name' => '', 'cid' => '', 'phase' => 0, 'due' => '', 'shared' => false]],
        'item' => ['items', ['title' => '', 'kind' => 'general', 'date' => '', 'time' => '', 'pid' => '', 'cid' => '', 'done' => false, 'type' => 'task', 'cancelled' => false, 'days' => '', 'end_time' => '', 'until_date' => '', 'skip' => [], 'after_id' => '', 'shared' => false]],
        'client' => ['clients', ['name' => '', 'phone' => '', 'email' => '', 'notes' => []]],
        'category' => ['categories', ['label' => '', 'color' => '', 'colorClass' => '', 'icon' => '']],
    ];

    public function __construct(private PDO $pdo, private int $userId)
    {
    }

    public static function supports(string $type): bool
    {
        return isset(self::SCHEMA[$type]);
    }

    public function find(string $type, string $id): ?array
    {
        [$table] = self::SCHEMA[$type];
        $stmt = $this->pdo->prepare("SELECT * FROM `{$table}` WHERE user_id = ? AND id = ? FOR UPDATE");
        $stmt->execute([$this->userId, $id]);
        $row = $stmt->fetch();

        return $row ? $this->hydrate($type, $row) : null;
    }

    /** Fields missing from $payload keep their stored value, so partial updates are safe. */
    public function save(string $type, string $id, array $payload, int $editedAt): void
    {
        [$table, $defaults] = self::SCHEMA[$type];
        $data = array_merge($defaults, $this->find($type, $id) ?? [], $payload);

        $values = [];
        foreach ($defaults as $column => $default) {
            $value = $data[$column] ?? $default;
            $values[] = match (true) {
                is_array($default) => json_encode($value, JSON_UNESCAPED_UNICODE),
                is_bool($default) => $value ? 1 : 0,
                is_int($default) => (int)$value,
                default => is_scalar($value) ? (string)$value : $default,
            };
        }

        $columns = array_merge(array_keys($defaults), ['client_ts', 'is_deleted']);
        $names = implode(', ', array_map(fn (string $c): string => "`{$c}`", $columns));
        $marks = implode(', ', array_fill(0, count($columns) + 2, '?'));
        $updates = implode(', ', array_map(fn (string $c): string => "`{$c}` = VALUES(`{$c}`)", $columns));

        $this->pdo->prepare("INSERT INTO `{$table}` (id, user_id, {$names}) VALUES ({$marks}) ON DUPLICATE KEY UPDATE {$updates}")
            ->execute([$id, $this->userId, ...$values, $editedAt, 0]);
    }

    public function delete(string $type, string $id, int $editedAt): void
    {
        [$table] = self::SCHEMA[$type];
        $this->pdo->prepare("UPDATE `{$table}` SET is_deleted = 1, client_ts = ? WHERE user_id = ? AND id = ?")
            ->execute([$editedAt, $this->userId, $id]);
    }

    /** All entity types changed since the given time (milliseconds), keyed by table name. */
    public function changedSince(int $sinceMs): array
    {
        $result = [];
        foreach (self::SCHEMA as $type => [$table]) {
            // One second of overlap: updated_at has second precision and re-applying a row is harmless.
            $since = $sinceMs > 0 ? 'AND updated_at >= FROM_UNIXTIME(?)' : '';
            $stmt = $this->pdo->prepare("SELECT * FROM `{$table}` WHERE user_id = ? {$since}");
            $stmt->execute($sinceMs > 0 ? [$this->userId, intdiv($sinceMs, 1000) - 1] : [$this->userId]);
            $result[$table] = array_map(function (array $row) use ($type): array {
                unset($row['user_id'], $row['created_at'], $row['updated_at'], $row['client_ts']);
                return $this->hydrate($type, $row);
            }, $stmt->fetchAll());
        }

        return $result;
    }

    /**
     * What other members shared: their shared projects and items, plus the name and
     * phone (never e-mail or notes) of the parties those rows point to.
     *
     * @param list<int> $ownerIds
     */
    public function sharedBy(array $ownerIds): array
    {
        $result = ['projects' => [], 'items' => [], 'clients' => []];
        if ($ownerIds === []) {
            return $result;
        }

        $marks = implode(', ', array_fill(0, count($ownerIds), '?'));
        $parties = [];
        foreach (['project' => 'projects', 'item' => 'items'] as $type => $table) {
            $stmt = $this->pdo->prepare("SELECT * FROM `{$table}`
                WHERE user_id IN ({$marks}) AND shared = 1 AND is_deleted = 0");
            $stmt->execute($ownerIds);
            foreach ($stmt->fetchAll() as $row) {
                $owner = (int)$row['user_id'];
                if ($row['cid'] !== '') {
                    $parties[$owner . ':' . $row['cid']] = [$owner, $row['cid']];
                }
                unset($row['user_id'], $row['created_at'], $row['updated_at'], $row['client_ts']);
                $result[$table][] = $this->hydrate($type, $row) + ['owner' => $owner];
            }
        }

        $stmt = $this->pdo->prepare('SELECT id, name, phone FROM clients WHERE user_id = ? AND id = ? AND is_deleted = 0');
        foreach ($parties as [$owner, $id]) {
            $stmt->execute([$owner, $id]);
            if ($client = $stmt->fetch()) {
                $result['clients'][] = $client + ['owner' => $owner];
            }
        }

        return $result;
    }

    private function hydrate(string $type, array $row): array
    {
        if (array_key_exists('shared', $row)) {
            $row['shared'] = (bool)$row['shared'];
        }
        if ($type === 'item') {
            $row['done'] = (bool)$row['done'];
            $row['cancelled'] = (bool)($row['cancelled'] ?? false);
            $row['skip'] = $row['skip'] ? json_decode($row['skip'], true) : [];
        }
        if ($type === 'client') {
            $row['notes'] = $row['notes'] ? json_decode($row['notes'], true) : [];
        }

        return $row;
    }
}
