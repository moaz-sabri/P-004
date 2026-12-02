<?php
/** Domain rules shared by sync endpoints. */

declare(strict_types=1);

require_once __DIR__ . '/../lang.php';

final class SyncService
{
    private const ENTITY_TABLES = [
        'project' => 'projects',
        'item' => 'items',
        'client' => 'clients',
        'category' => 'categories',
        'setting' => 'user_settings',
    ];

    private const ACTIONS = ['create', 'update', 'delete'];

    public static function tableForEntity(string $entityType): ?string
    {
        return self::ENTITY_TABLES[$entityType] ?? null;
    }

    public static function isValidAction(string $action): bool
    {
        return in_array($action, self::ACTIONS, true);
    }

    /** Ids are rendered into HTML attributes by the client, so keep them to a safe alphabet. */
    public static function isValidId(mixed $id): bool
    {
        return (is_string($id) || is_int($id)) && preg_match('/^[A-Za-z0-9_-]{1,64}$/', (string)$id) === 1;
    }

    public static function validateBatch(array $changes, int $maxChanges = 500): void
    {
        if (count($changes) > $maxChanges) {
            json_response(['success' => false, 'error' => __('sync.too_many')], 413);
        }

        foreach ($changes as $index => $change) {
            if (!is_array($change)) {
                json_response(['success' => false, 'error' => __('sync.op_invalid', ['index' => $index])], 400);
            }

            $entityType = (string)($change['entity_type'] ?? '');
            $entityId = (string)($change['entity_id'] ?? '');
            $action = (string)($change['action'] ?? '');
            $operationId = (string)($change['operation_id'] ?? '');

            if (self::tableForEntity($entityType) === null || $entityType === 'setting') {
                if ($entityType !== 'setting') {
                    json_response(['success' => false, 'error' => __('sync.entity_invalid', ['index' => $index])], 400);
                }
            }
            if (!self::isValidId($entityId) || !self::isValidAction($action)) {
                json_response(['success' => false, 'error' => __('sync.payload_invalid', ['index' => $index])], 400);
            }
            if ($operationId !== '' && !preg_match('/^[A-Za-z0-9_-]{8,64}$/', $operationId)) {
                json_response(['success' => false, 'error' => __('sync.id_invalid', ['index' => $index])], 400);
            }
        }
    }
}
