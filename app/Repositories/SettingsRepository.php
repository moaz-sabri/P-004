<?php
declare(strict_types=1);

namespace App\Repositories;

use App\Core\Database;

/** Per-user key/value settings (theme, week start, project phases …). */
final class SettingsRepository
{
    /** @return array<string,string> */
    public function all(int $userId): array
    {
        return Database::table('user_settings')->where('user_id', $userId)->pluck('setting_value', 'setting_key')
            ->map(fn ($v): string => (string) $v)->all();
    }

    public function get(int $userId, string $key): string
    {
        return (string) Database::table('user_settings')->where('user_id', $userId)->where('setting_key', $key)->value('setting_value');
    }

    public function set(int $userId, string $key, string $value): void
    {
        Database::table('user_settings')->upsert(
            [['user_id' => $userId, 'setting_key' => $key, 'setting_value' => $value]],
            ['user_id', 'setting_key'],
            ['setting_value']
        );
    }
}
