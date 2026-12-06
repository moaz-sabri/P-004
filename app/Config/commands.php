<?php
// Project commands for `php bin/console` (migrate, migrate:baseline and migrate:status are built in).
declare(strict_types=1);

use App\Services\PushService;

return [
    'reminders:send' => ['Send due reminders (run every minute: the cron-004 service)', function (): int {
        $woken = (new PushService())->sendDue(new DateTimeImmutable());
        echo $woken > 0 ? "Woke $woken user(s).\n" : '';
        return 0;
    }],
];
