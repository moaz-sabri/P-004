<?php
// Project commands for `php bin/console` (migrate, migrate:baseline and migrate:status are built in).
declare(strict_types=1);

use App\Models\User;
use App\Services\{AuthService, PushService};

return [
    // Accounts come from TAM, so API tests cannot register. This makes a disposable local
    // account with a session token — never in production.
    'user:test-session' => ['Create a disposable test account and print its session token (not in production)', function (): int {
        if (env('APP_ENV', 'development') === 'production') {
            fwrite(STDERR, "Refused in production.\n");
            return 1;
        }
        $tamUid = 'test-' . bin2hex(random_bytes(6));
        $id = (int) User::query()->create([
            'tam_uid' => $tamUid, 'username' => $tamUid, 'name' => $tamUid, 'email' => '', 'password_hash' => '',
            'role' => 'user', 'plan' => 'user', 'tam_refresh' => 'test', 'tam_checked_at' => time() + 86400 * 3650,
        ])->getKey();
        echo AuthService::token(['id' => $id, 'role' => 'user']) . "\n";
        return 0;
    }],
    'reminders:send' => ['Send due reminders (run every minute: the cron-004 service)', function (): int {
        $woken = (new PushService())->sendDue(new DateTimeImmutable());
        echo $woken > 0 ? "Woke $woken user(s).\n" : '';
        return 0;
    }],
];
