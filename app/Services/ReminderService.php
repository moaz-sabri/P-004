<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\Lang;
use App\Repositories\{PushRepository, ReminderRepository, SettingsRepository};

/** Decides what is due and records it, so each reminder is sent once (bin/console reminders:send, every minute). */
final class ReminderService
{
    public const LEADS = [15, 30, 60, 120, 1440];
    private const DEFAULT_LEAD = 60;
    private const DEFAULT_DONE_PHASES = [3, 4];

    public function __construct(
        private readonly ReminderRepository $reminders = new ReminderRepository(),
        private readonly PushRepository $push = new PushRepository(),
        private readonly SettingsRepository $settings = new SettingsRepository(),
    ) {
    }

    /**
     * Pure rule. Timed items are due from "lead" minutes before until shortly after they start;
     * dated ones without a time are due between 08:00 and noon. Shifts never remind.
     *
     * @return list<array{ref:string,title:string,body:string}>
     */
    public static function due(array $items, array $projects, array $donePhases, int $lead, \DateTimeImmutable $now, string $lang = 'en'): array
    {
        $previous = Lang::current();
        Lang::set($lang);
        $due = [];
        $today = $now->format('Y-m-d');
        $morning = $now->format('H') >= '08' && $now->format('H') < '12';

        foreach ($items as $item) {
            if ($item['type'] === 'shift' || $item['done'] || $item['cancelled'] || $item['date'] === '') {
                continue;
            }
            if ($item['time'] === '') {
                if ($morning && $item['date'] === $today) {
                    $due[] = ['ref' => "item:{$item['id']}:{$item['date']}", 'title' => $item['title'], 'body' => Lang::t('reminder.today')];
                }
                continue;
            }
            $time = substr($item['time'], 0, 5);
            $start = \DateTimeImmutable::createFromFormat('!Y-m-d H:i', "{$item['date']} {$time}", $now->getTimezone());
            if ($start !== false && $now >= $start->modify("-{$lead} minutes") && $now < $start->modify('+10 minutes')) {
                $day = $item['date'] === $today ? Lang::t('reminder.today') : $item['date'];
                $due[] = ['ref' => "item:{$item['id']}:{$item['date']}T{$time}", 'title' => $item['title'], 'body' => Lang::t('reminder.at_time', ['day' => $day, 'time' => $time])];
            }
        }
        foreach ($projects as $project) {
            if ($morning && $project['due'] === $today && !in_array((int) $project['phase'], $donePhases, true)) {
                $due[] = ['ref' => "project:{$project['id']}:{$today}", 'title' => Lang::t('reminder.delivery') . $project['name'], 'body' => Lang::t('reminder.delivery_today')];
            }
        }
        Lang::set($previous);
        return $due;
    }

    /**
     * Records everything newly due and returns the users to wake up.
     *
     * @return list<int>
     */
    public function collect(\DateTimeImmutable $now): array
    {
        $users = [];
        $zones = [];
        foreach ($this->push->subscriptions() as $row) {
            $zones[(int) $row['user_id']] = [(string) $row['timezone'], (string) $row['lang']];   // the newest device wins
        }
        foreach ($zones as $userId => [$zone, $lang]) {
            $local = $now->setTimezone(new \DateTimeZone($zone));
            $from = $local->modify('-1 day')->format('Y-m-d');
            $to = $local->modify('+2 days')->format('Y-m-d');
            $due = self::due($this->reminders->items($userId, $from, $to), $this->reminders->projects($userId, $from, $to),
                $this->donePhases($userId), $this->lead($userId), $local, $lang);
            foreach ($due as $reminder) {
                if ($this->reminders->record($userId, $reminder)) {
                    $users[$userId] = $userId;
                }
            }
        }
        $this->reminders->prune(40);
        return array_values($users);
    }

    public function record(int $userId, array $reminder): bool
    {
        return $this->reminders->record($userId, $reminder);
    }

    /** What a woken device should display. */
    public function recent(int $userId): array
    {
        return $this->reminders->since($userId, 600);
    }

    private function lead(int $userId): int
    {
        $lead = (int) $this->settings->get($userId, 'reminderLead');
        return in_array($lead, self::LEADS, true) ? $lead : self::DEFAULT_LEAD;
    }

    private function donePhases(int $userId): array
    {
        $phases = json_decode($this->settings->get($userId, 'projectPhases'), true);
        if (!is_array($phases) || $phases === []) {
            return self::DEFAULT_DONE_PHASES;
        }
        return array_map('intval', array_column(array_filter($phases, fn ($p): bool => !empty($p['done'])), 'id'));
    }
}
