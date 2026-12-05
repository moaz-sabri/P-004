<?php
// When reminders are due, and the VAPID signature browsers check.
declare(strict_types=1);

use App\Services\{ReminderService, WebPush};

$zone = new DateTimeZone('Europe/Paris');
$at = fn (string $time): DateTimeImmutable => new DateTimeImmutable("2026-03-10 {$time}", $zone);
$item = fn (array $over = []): array => $over + ['id' => 'a', 'title' => 't', 'type' => 'task', 'date' => '2026-03-10', 'time' => '14:00', 'done' => 0, 'cancelled' => 0];
$count = fn (array $items, string $time, int $lead = 60, array $projects = []): int => count(ReminderService::due($items, $projects, [3], $lead, $at($time)));

return [
    'timed items remind from the lead time until shortly after' => function () use ($count, $item): void {
        assert_same(0, $count([$item()], '12:59'));
        assert_same(1, $count([$item()], '13:00'));
        assert_same(0, $count([$item()], '14:30'));
        assert_same(1, $count([$item(['date' => '2026-03-11', 'time' => '09:00'])], '09:30', 1440), 'a day before');
    },
    'closed items, shifts and unbooked never remind' => function () use ($count, $item): void {
        assert_same(0, $count([$item(['done' => 1]), $item(['cancelled' => 1]), $item(['type' => 'shift']), $item(['date' => ''])], '13:30'));
    },
    'untimed items and deliveries remind in the morning' => function () use ($count, $item): void {
        assert_same(0, $count([$item(['time' => ''])], '07:59'));
        assert_same(1, $count([$item(['time' => ''])], '08:00'));
        $projects = [['id' => 'p', 'name' => 'n', 'phase' => 0, 'due' => '2026-03-10'], ['id' => 'q', 'name' => 'm', 'phase' => 3, 'due' => '2026-03-10']];
        assert_same(1, $count([], '09:00', 60, $projects), 'unfinished deliveries only');
    },
    'only browser push services are contacted' => function (): void {
        assert_true(WebPush::isAllowedEndpoint('https://fcm.googleapis.com/fcm/send/x'));
        assert_same(false, WebPush::isAllowedEndpoint('http://fcm.googleapis.com/x'));
        assert_same(false, WebPush::isAllowedEndpoint('https://evil.test/x'));
        assert_same(false, WebPush::isAllowedEndpoint('https://fcm.googleapis.com.evil.test/x'));
    },
    'VAPID signatures verify' => function (): void {
        $key = openssl_pkey_new(['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC]);
        openssl_pkey_export($key, $pem);
        $public = openssl_pkey_get_details($key)['key'];
        $decode = fn (string $v): string => base64_decode(strtr($v, '-_', '+/'));
        $integer = function (string $v): string {
            $v = ltrim($v, "\0");
            $v = ord($v[0]) > 127 ? "\0" . $v : $v;
            return "\x02" . chr(strlen($v)) . $v;
        };
        for ($i = 0; $i < 50; $i++) {
            [$head, $body, $signature] = explode('.', WebPush::token($pem, 'https://x', 'mailto:a@b.c', 1000 + $i));
            $raw = $decode($signature);
            assert_same(64, strlen($raw));
            $pair = $integer(substr($raw, 0, 32)) . $integer(substr($raw, 32));
            assert_same(1, openssl_verify("{$head}.{$body}", "\x30" . chr(strlen($pair)) . $pair, $public, OPENSSL_ALGO_SHA256));
        }
        assert_same(65, strlen($decode(WebPush::publicFrom($pem))));
    },
];
