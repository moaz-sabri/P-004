<?php
// Tokens and roles. Runs with tests/php/run.php (Docker: docker compose exec app-004 composer test).
declare(strict_types=1);

use App\Services\{AccessPolicy, AuthService};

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
    'usernames: letters, digits, _ . - and 3 to 50 long' => function (): void {
        assert_true(AuthService::validUsername('سارة_1'));
        assert_same(false, AuthService::validUsername('ab'));
        assert_same(false, AuthService::validUsername('a b c'));
    },
    'roles grant what the policy says' => function (): void {
        assert_true(AccessPolicy::has(['role' => 'admin'], 'anything'));
        assert_true(AccessPolicy::has(['role' => 'editor'], 'projects.manage'));
        assert_same(false, AccessPolicy::has(['role' => 'viewer'], 'projects.manage'));
        assert_same(false, AccessPolicy::has(['role' => 'unknown'], 'projects.view'));
    },
];
