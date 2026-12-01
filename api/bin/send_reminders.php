<?php
/** Run every minute (see the "cron" service in docker-compose.yml). */

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    exit;
}

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../services/ReminderService.php';
require_once __DIR__ . '/../services/WebPush.php';

$pdo = get_db_connection();
$push = new WebPush($pdo, get_env_var('PUSH_CONTACT', 'mailto:admin@example.com'));

foreach ((new ReminderService($pdo))->collect(new DateTimeImmutable()) as $userId) {
    $push->wake($userId);
}
