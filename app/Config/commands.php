<?php
// Project commands for `php bin/console` (migrate, migrate:baseline and migrate:status are built in).
declare(strict_types=1);

use App\Services\{BuildService, PushService};

return [
    'build' => ['Deployable zip for a plain PHP server (nginx or Apache): [--out=dist/daftar.zip]', function (array $o): int {
        try {
            $r = (new BuildService())->run(isset($o['out']) ? (string) $o['out'] : null);
        } catch (RuntimeException $e) {
            fwrite(STDERR, 'خطأ: ' . $e->getMessage() . "\n");
            return 1;
        }
        foreach ($r['warnings'] as $w) {
            echo "تنبيه: $w\n";
        }
        printf("تم: %s\n%d ملف، %.1f MB\nاقرأ DEPLOY.txt داخل الزيب لخطوات الرفع.\n", $r['path'], $r['files'], $r['bytes'] / 1048576);
        return 0;
    }],
    'reminders:send' => ['Send due reminders (run every minute: the cron-004 service)', function (): int {
        $woken = (new PushService())->sendDue(new DateTimeImmutable());
        echo $woken > 0 ? "Woke $woken user(s).\n" : '';
        return 0;
    }],
];
