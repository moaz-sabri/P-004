<?php
declare(strict_types=1);

namespace App\Repositories;

use App\Core\Database;

/** Subscribed devices and the VAPID signing key. */
final class PushRepository
{
    /** Oldest first, so the newest device of a user decides its time zone and language. */
    public function subscriptions(): array
    {
        return Database::table('push_subscriptions')->orderBy('created_at')->orderBy('id')->get(['user_id', 'timezone', 'lang'])
            ->map(fn ($r): array => (array) $r)->all();
    }

    public function devices(int $userId): array
    {
        return Database::table('push_subscriptions')->where('user_id', $userId)->get(['id', 'endpoint'])->map(fn ($r): array => (array) $r)->all();
    }

    /** A device belongs to whoever enabled it last. */
    public function subscribe(int $userId, string $endpoint, string $zone, string $lang): void
    {
        Database::table('push_subscriptions')->upsert(
            [['user_id' => $userId, 'endpoint' => $endpoint, 'endpoint_hash' => hash('sha256', $endpoint), 'timezone' => $zone, 'lang' => $lang, 'created_at' => gmdate('Y-m-d H:i:s')]],
            ['endpoint_hash'],
            ['user_id', 'timezone', 'lang', 'created_at']
        );
    }

    public function unsubscribe(int $userId, string $endpoint): void
    {
        Database::table('push_subscriptions')->where('endpoint_hash', hash('sha256', $endpoint))->where('user_id', $userId)->delete();
    }

    public function forget(int $deviceId): void
    {
        Database::table('push_subscriptions')->where('id', $deviceId)->delete();
    }

    public function key(string $name): ?string
    {
        $v = Database::table('app_keys')->where('name', $name)->value('value');
        return $v === null ? null : (string) $v;
    }

    public function addKey(string $name, string $value): void
    {
        Database::table('app_keys')->insertOrIgnore(['name' => $name, 'value' => $value]);
    }
}
