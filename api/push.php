<?php
/** Reminders API: GET returns the public key and what to show now; POST manages this device. */

declare(strict_types=1);

require_once __DIR__ . '/lang.php';

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/middleware.php';
require_once __DIR__ . '/authorization.php';
require_once __DIR__ . '/services/ReminderService.php';
require_once __DIR__ . '/services/WebPush.php';

$pdo = get_db_connection();
$user = require_auth($pdo);
require_permission($user, 'sync.use');
$userId = (int)$user['id'];
$push = new WebPush($pdo, get_env_var('PUSH_CONTACT', 'mailto:admin@example.com'));
$reminders = new ReminderService($pdo);

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET') {
    json_response(['success' => true, 'public_key' => $push->publicKey(), 'reminders' => $reminders->recent($userId)]);
}

require_request_method('POST');
require_json_request();
require_csrf();
$input = get_json_input();
$action = (string)($input['action'] ?? '');

if ($action === 'test') {
    enforce_rate_limit('push-test', 5, 300);
    $reminders->record($userId, ['ref' => 'test:' . bin2hex(random_bytes(6)), 'title' => 'Daftar', 'body' => __('push.test_body')]);
    json_response(['success' => true, 'delivered' => $push->wake($userId)]);
}

$endpoint = require_non_empty_string($input['endpoint'] ?? null, 'endpoint', 2000);
$hash = hash('sha256', $endpoint);

if ($action === 'subscribe') {
    $zone = (string)($input['timezone'] ?? '');
    if (!WebPush::isAllowedEndpoint($endpoint) || !in_array($zone, DateTimeZone::listIdentifiers(DateTimeZone::ALL_WITH_BC), true)) {
        json_response(['success' => false, 'error' => __('push.unsupported')], 400);
    }
    // A device belongs to whoever enabled it last.
    $pdo->prepare('INSERT INTO push_subscriptions (user_id, endpoint, endpoint_hash, timezone, lang) VALUES (?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), timezone = VALUES(timezone), lang = VALUES(lang), created_at = CURRENT_TIMESTAMP')
        ->execute([$userId, $endpoint, $hash, $zone, request_lang()]);
} elseif ($action === 'unsubscribe') {
    $pdo->prepare('DELETE FROM push_subscriptions WHERE endpoint_hash = ? AND user_id = ?')->execute([$hash, $userId]);
} else {
    json_response(['success' => false, 'error' => __('common.unknown_action')], 400);
}

json_response(['success' => true]);
