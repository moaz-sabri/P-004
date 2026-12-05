<?php
declare(strict_types=1);

namespace App\Repositories;

use App\Core\Database;

/** Reminders already recorded (each one once) and the rows they are computed from. */
final class ReminderRepository
{
    public function items(int $userId, string $from, string $to): array
    {
        return Database::table('items')->where('user_id', $userId)->where('is_deleted', 0)->whereBetween('date', [$from, $to])
            ->get(['id', 'title', 'type', 'date', 'time', 'done', 'cancelled'])->map(fn ($r): array => (array) $r)->all();
    }

    public function projects(int $userId, string $from, string $to): array
    {
        return Database::table('projects')->where('user_id', $userId)->where('is_deleted', 0)->whereBetween('due', [$from, $to])
            ->get(['id', 'name', 'phase', 'due'])->map(fn ($r): array => (array) $r)->all();
    }

    /** False when it was recorded before. */
    public function record(int $userId, array $reminder): bool
    {
        return Database::table('reminders')->insertOrIgnore([
            'user_id' => $userId, 'ref' => $reminder['ref'], 'title' => mb_substr($reminder['title'], 0, 300),
            'body' => mb_substr($reminder['body'], 0, 100), 'created_at' => gmdate('Y-m-d H:i:s'),
        ]) > 0;
    }

    public function since(int $userId, int $seconds): array
    {
        return Database::table('reminders')->where('user_id', $userId)->where('created_at', '>=', gmdate('Y-m-d H:i:s', time() - $seconds))
            ->orderBy('created_at')->get(['ref', 'title', 'body'])->map(fn ($r): array => (array) $r)->all();
    }

    public function prune(int $days): void
    {
        Database::table('reminders')->where('created_at', '<', gmdate('Y-m-d H:i:s', time() - $days * 86400))->delete();
    }
}
