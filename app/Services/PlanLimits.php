<?php
declare(strict_types=1);

namespace App\Services;

/**
 * What each TAM plan allows in this project. TAM only says which plan the account has;
 * the limits and the counting live here. null = unlimited.
 */
final class PlanLimits
{
    private const PLANS = [
        'user' => ['projects' => 10, 'clients' => 50, 'family_members' => 4, 'push' => true],
        'member' => ['projects' => 100, 'clients' => 500, 'family_members' => 10, 'push' => true],
        'contributor' => ['projects' => null, 'clients' => null, 'family_members' => 20, 'push' => true],
    ];

    /** @return array<string, int|bool|null> */
    public static function for(string $plan): array
    {
        return self::PLANS[$plan] ?? self::PLANS['user'];
    }

    public static function limit(string $plan, string $key): int|bool|null
    {
        return self::for($plan)[$key] ?? null;
    }
}
