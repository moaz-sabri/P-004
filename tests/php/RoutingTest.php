<?php
declare(strict_types=1);

use App\Core\{App, Request, Response};

$routes = fn () => require base_path('app/routes.php');

return [
    'the API refuses guests with auth_required' => function () use ($routes): void {
        $res = App::handle($routes(), new Request('GET', '/api/auth/me'));
        assert_same(401, $res->status);
        assert_same('auth_required', json_decode($res->body, true)['error']['code']);
    },
    'unknown API paths are a JSON 404' => function () use ($routes): void {
        $res = App::handle($routes(), new Request('GET', '/api/nothing'));
        assert_same(404, $res->status);
        assert_same(false, json_decode($res->body, true)['ok']);
    },
    'the CSP allows no inline scripts' => function (): void {
        assert_true(str_contains(Response::securityHeaders()['Content-Security-Policy'], "script-src 'self';"));
    },
];
