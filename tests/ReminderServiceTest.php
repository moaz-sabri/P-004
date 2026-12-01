<?php

declare(strict_types=1);

require __DIR__ . '/../api/services/ReminderService.php';
require __DIR__ . '/../api/services/WebPush.php';

function check(bool $condition, string $message): void
{
    if (!$condition) {
        fwrite(STDERR, "FAILED: {$message}\n");
        exit(1);
    }
}

$zone = new DateTimeZone('Europe/Paris');
$at = fn (string $time): DateTimeImmutable => new DateTimeImmutable("2026-03-10 {$time}", $zone);
$item = fn (array $over = []): array => $over + ['id' => 'a', 'title' => 't', 'type' => 'task', 'date' => '2026-03-10', 'time' => '14:00', 'done' => 0, 'cancelled' => 0];
$count = fn (array $items, string $time, int $lead = 60, array $projects = []): int
    => count(ReminderService::due($items, $projects, [3], $lead, $at($time)));

check($count([$item()], '12:59') === 0, 'not before the lead time');
check($count([$item()], '13:00') === 1, 'one hour before');
check($count([$item()], '14:30') === 0, 'not long after it started');
check($count([$item(['done' => 1]), $item(['cancelled' => 1]), $item(['type' => 'shift']), $item(['date' => ''])], '13:30') === 0, 'closed, shifts and unbooked never remind');
check($count([$item(['date' => '2026-03-11', 'time' => '09:00'])], '09:30', 1440) === 1, 'a day before');
check($count([$item(['time' => ''])], '07:59') === 0 && $count([$item(['time' => ''])], '08:00') === 1, 'untimed in the morning');
$projects = [['id' => 'p', 'name' => 'n', 'phase' => 0, 'due' => '2026-03-10'], ['id' => 'q', 'name' => 'm', 'phase' => 3, 'due' => '2026-03-10']];
check($count([], '09:00', 60, $projects) === 1, 'unfinished deliveries only');

check(WebPush::isAllowedEndpoint('https://fcm.googleapis.com/fcm/send/x'), 'push service allowed');
check(!WebPush::isAllowedEndpoint('http://fcm.googleapis.com/x') && !WebPush::isAllowedEndpoint('https://evil.test/x')
    && !WebPush::isAllowedEndpoint('https://fcm.googleapis.com.evil.test/x'), 'anything else refused');

$key = openssl_pkey_new(['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC]);
openssl_pkey_export($key, $pem);
$public = openssl_pkey_get_details($key)['key'];
$decode = fn (string $v): string => base64_decode(strtr($v, '-_', '+/'));
$integer = function (string $v): string {
    $v = ltrim($v, "\0");
    $v = ord($v[0]) > 127 ? "\0" . $v : $v;
    return "\x02" . chr(strlen($v)) . $v;
};
for ($i = 0; $i < 200; $i++) {
    [$head, $body, $signature] = explode('.', WebPush::token($pem, 'https://x', 'mailto:a@b.c', 1000 + $i));
    $raw = $decode($signature);
    check(strlen($raw) === 64, 'signature is 64 bytes');
    $pair = $integer(substr($raw, 0, 32)) . $integer(substr($raw, 32));
    check(openssl_verify("{$head}.{$body}", "\x30" . chr(strlen($pair)) . $pair, $public, OPENSSL_ALGO_SHA256) === 1, 'signature verifies');
}
check(strlen($decode(WebPush::publicFrom($pem))) === 65, 'public key is an uncompressed point');

echo "Reminder tests passed.\n";
