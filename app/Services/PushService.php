<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\{HttpException, Lang};
use App\Repositories\PushRepository;

/** Reminder devices of a user: subscribe, unsubscribe, send a test. */
final class PushService
{
    public function __construct(
        private readonly PushRepository $devices = new PushRepository(),
        private readonly ReminderService $reminders = new ReminderService(),
        private readonly WebPush $push = new WebPush(),
    ) {
    }

    /** The key browsers subscribe with, and what a woken device should show now. */
    public function status(array $user): array
    {
        AccessPolicy::require($user, 'sync.use');
        return ['public_key' => $this->push->publicKey(), 'reminders' => $this->reminders->recent($user['id'])];
    }

    public function act(array $user, array $input, string $ip): array
    {
        AccessPolicy::require($user, 'sync.use');
        $action = (string) ($input['action'] ?? '');
        if ($action === 'test') {
            AuthService::limit('push-test', $ip, 5, 300);
            $this->reminders->record($user['id'], ['ref' => 'test:' . bin2hex(random_bytes(6)), 'title' => Lang::t('app.title'), 'body' => Lang::t('push.test_body')]);
            return ['delivered' => $this->push->wake($user['id'])];
        }
        $endpoint = is_string($input['endpoint'] ?? null) ? trim($input['endpoint']) : '';
        if ($endpoint === '' || strlen($endpoint) > 2000) {
            throw new HttpException('invalid_input', 400, Lang::t('request.field_invalid', ['field' => 'endpoint']));
        }
        if ($action === 'subscribe') {
            $zone = (string) ($input['timezone'] ?? '');
            if (!WebPush::isAllowedEndpoint($endpoint) || !in_array($zone, \DateTimeZone::listIdentifiers(\DateTimeZone::ALL_WITH_BC), true)) {
                throw new HttpException('invalid_input', 400, Lang::t('push.unsupported'));
            }
            $this->devices->subscribe($user['id'], $endpoint, $zone, Lang::current());
        } elseif ($action === 'unsubscribe') {
            $this->devices->unsubscribe($user['id'], $endpoint);
        } else {
            throw new HttpException('invalid_input', 400, Lang::t('common.unknown_action'));
        }
        return [];
    }

    /** Run every minute: records what is due and wakes those users' devices. */
    public function sendDue(\DateTimeImmutable $now): int
    {
        $users = $this->reminders->collect($now);
        foreach ($users as $userId) {
            $this->push->wake($userId);
        }
        return count($users);
    }
}
