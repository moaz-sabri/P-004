<?php

declare(strict_types=1);

require_once __DIR__ . '/../lang.php';

/** Decides what is due and records it, so each reminder is sent once. */
final class ReminderService
{
    public const LEADS = [15, 30, 60, 120, 1440];
    private const DEFAULT_LEAD = 60;
    private const DEFAULT_DONE_PHASES = [3, 4];

    public function __construct(private PDO $pdo)
    {
    }

    /**
     * Pure rule. Timed items are due from "lead" minutes before until shortly after
     * they start; dated ones without a time are due between 08:00 and noon.
     * Shifts never remind.
     *
     * @return list<array{ref: string, title: string, body: string}>
     */
    public static function due(array $items, array $projects, array $donePhases, int $lead, DateTimeImmutable $now, string $lang = 'en'): array
    {
        $due = [];
        $today = $now->format('Y-m-d');
        $morning = $now->format('H') >= '08' && $now->format('H') < '12';

        foreach ($items as $item) {
            if ($item['type'] === 'shift' || $item['done'] || $item['cancelled'] || $item['date'] === '') {
                continue;
            }
            if ($item['time'] === '') {
                if ($morning && $item['date'] === $today) {
                    $due[] = ['ref' => "item:{$item['id']}:{$item['date']}", 'title' => $item['title'], 'body' => __('reminder.today', [], $lang)];
                }
                continue;
            }
            $time = substr($item['time'], 0, 5);
            $start = DateTimeImmutable::createFromFormat('!Y-m-d H:i', "{$item['date']} {$time}", $now->getTimezone());
            if ($start !== false && $now >= $start->modify("-{$lead} minutes") && $now < $start->modify('+10 minutes')) {
                $day = $item['date'] === $today ? __('reminder.today', [], $lang) : $item['date'];
                $due[] = ['ref' => "item:{$item['id']}:{$item['date']}T{$time}", 'title' => $item['title'], 'body' => __('reminder.at_time', ['day' => $day, 'time' => $time], $lang)];
            }
        }

        foreach ($projects as $project) {
            if ($morning && $project['due'] === $today && !in_array((int)$project['phase'], $donePhases, true)) {
                $due[] = ['ref' => "project:{$project['id']}:{$today}", 'title' => __('reminder.delivery', [], $lang) . $project['name'], 'body' => __('reminder.delivery_today', [], $lang)];
            }
        }

        return $due;
    }

    /**
     * Records everything newly due and returns the users to wake up.
     *
     * @return list<int>
     */
    public function collect(DateTimeImmutable $now): array
    {
        $users = [];
        // The newest device decides the user's time zone and language.
        $rows = $this->pdo->query('SELECT user_id, timezone, lang FROM push_subscriptions ORDER BY created_at, id')->fetchAll();
        $langs = array_column($rows, 'lang', 'user_id');

        foreach (array_column($rows, 'timezone', 'user_id') as $userId => $zone) {
            $lang = normalize_lang($langs[$userId] ?? null);
            $userId = (int)$userId;
            $local = $now->setTimezone(new DateTimeZone($zone));
            $range = [$userId, $local->modify('-1 day')->format('Y-m-d'), $local->modify('+2 days')->format('Y-m-d')];
            $items = $this->rows('SELECT id, title, type, date, time, done, cancelled FROM items
                WHERE user_id = ? AND is_deleted = 0 AND date BETWEEN ? AND ?', $range);
            $projects = $this->rows('SELECT id, name, phase, due FROM projects
                WHERE user_id = ? AND is_deleted = 0 AND due BETWEEN ? AND ?', $range);

            foreach (self::due($items, $projects, $this->donePhases($userId), $this->lead($userId), $local, $lang) as $reminder) {
                if ($this->record($userId, $reminder)) {
                    $users[$userId] = $userId;
                }
            }
        }
        $this->pdo->exec('DELETE FROM reminders WHERE created_at < NOW() - INTERVAL 40 DAY');

        return array_values($users);
    }

    /** False when this reminder was recorded before. */
    public function record(int $userId, array $reminder): bool
    {
        $stmt = $this->pdo->prepare('INSERT IGNORE INTO reminders (user_id, ref, title, body) VALUES (?, ?, ?, ?)');
        $stmt->execute([$userId, $reminder['ref'], $reminder['title'], $reminder['body']]);

        return $stmt->rowCount() > 0;
    }

    /** What a woken device should display. */
    public function recent(int $userId): array
    {
        return $this->rows('SELECT ref, title, body FROM reminders
            WHERE user_id = ? AND created_at >= NOW() - INTERVAL 10 MINUTE ORDER BY created_at', [$userId]);
    }

    private function rows(string $sql, array $params): array
    {
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);

        return $stmt->fetchAll();
    }

    private function setting(int $userId, string $key): string
    {
        $rows = $this->rows('SELECT setting_value FROM user_settings WHERE user_id = ? AND setting_key = ?', [$userId, $key]);

        return (string)($rows[0]['setting_value'] ?? '');
    }

    private function lead(int $userId): int
    {
        $lead = (int)$this->setting($userId, 'reminderLead');

        return in_array($lead, self::LEADS, true) ? $lead : self::DEFAULT_LEAD;
    }

    private function donePhases(int $userId): array
    {
        $phases = json_decode($this->setting($userId, 'projectPhases'), true);
        if (!is_array($phases) || $phases === []) {
            return self::DEFAULT_DONE_PHASES;
        }

        return array_map('intval', array_column(array_filter($phases, fn ($p): bool => !empty($p['done'])), 'id'));
    }
}
