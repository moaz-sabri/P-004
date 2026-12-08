<?php
// Session tokens, plan limits and roles. Runs with tests/php/run.php (Docker: docker compose exec app-004 composer test).
declare(strict_types=1);

use App\Services\{AccessPolicy, AuthService, PlanLimits};

putenv('APP_KEY=test-only-secret-0123456789012345678901');
$b64 = fn (string $s): string => rtrim(strtr(base64_encode($s), '+/', '-_'), '=');

return [
    'a valid token is accepted' => function (): void {
        assert_same(42, AuthService::verify(AuthService::token(['id' => 42, 'role' => 'user']))['sub']);
    },
    'a tampered token is rejected' => function () use ($b64): void {
        $parts = explode('.', AuthService::token(['id' => 42]));
        $parts[1] = $b64(json_encode(['sub' => 999, 'exp' => time() + 3600]));
        assert_same(null, AuthService::verify(implode('.', $parts)));
    },
    'an expired token is rejected' => function (): void {
        assert_same(null, AuthService::verify(AuthService::token(['id' => 42], time() - 86400 * 31)));
    },
    'plan limits: known plans map to limits, unknown plans fall back to the default' => function (): void {
        assert_same(10, PlanLimits::limit('user', 'projects'));
        assert_same(null, PlanLimits::limit('contributor', 'projects'));
        assert_same(PlanLimits::for('user'), PlanLimits::for('no-such-plan'));
    },
    'roles grant what the policy says' => function (): void {
        assert_true(AccessPolicy::has(['role' => 'admin'], 'anything'));
        assert_true(AccessPolicy::has(['role' => 'editor'], 'projects.manage'));
        assert_same(false, AccessPolicy::has(['role' => 'viewer'], 'projects.manage'));
        assert_same(false, AccessPolicy::has(['role' => 'unknown'], 'projects.view'));
    },
];
