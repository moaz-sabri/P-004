<?php
declare(strict_types=1);

namespace App\Services;

use App\Repositories\ChangeLogRepository;

/** The sync history a user can browse (filters: source, entity_type, status). */
final class ChangeLogService
{
    public function __construct(private readonly ChangeLogRepository $log = new ChangeLogRepository())
    {
    }

    public function page(array $user, array $query): array
    {
        AccessPolicy::require($user, 'audit.view');
        $filters = array_filter([
            'source' => in_array($query['source'] ?? '', ['online', 'offline'], true) ? $query['source'] : null,
            'entity_type' => in_array($query['entity_type'] ?? '', SyncService::TYPES, true) ? $query['entity_type'] : null,
            'status' => in_array($query['status'] ?? '', ['applied', 'conflict', 'resolved'], true) ? $query['status'] : null,
        ]);
        $limit = min(100, max(1, (int) ($query['limit'] ?? 50)));
        $offset = max(0, (int) ($query['offset'] ?? 0));
        return ['logs' => $this->log->page($user['id'], $filters, $limit, $offset), 'metrics' => $this->log->metrics($user['id'])];
    }
}
