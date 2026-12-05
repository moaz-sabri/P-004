<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\{Lang, Request, Response};
use App\Middleware\RequireAuth;
use App\Services\AuthService;

final class AuthController
{
    public function __construct(private readonly AuthService $auth = new AuthService())
    {
    }

    public function login(Request $r): Response
    {
        RequireAuth::requireJson($r);
        return Response::ok($this->auth->login($r->str('username', 50), (string) $r->input('password', ''), $r->ip()) + ['message' => Lang::t('auth.login_ok')]);
    }

    public function register(Request $r): Response
    {
        RequireAuth::requireJson($r);
        $data = $this->auth->register($r->str('username', 50), (string) $r->input('password', ''), $r->str('name', 100), $r->str('email', 100), $r->ip());
        return Response::ok($data + ['message' => Lang::t('auth.register_ok')], 201);
    }

    public function logout(): Response
    {
        $this->auth->logout();
        return Response::ok(['message' => Lang::t('auth.logout_ok')]);
    }

    public function me(Request $r): Response
    {
        return Response::ok($this->auth->me($r->attributes['user']));
    }

    public function claim(Request $r): Response
    {
        return Response::ok(['claimed_count' => $this->auth->claim($r->attributes['user'], $r->json()), 'message' => Lang::t('auth.claim_ok')]);
    }

    public function users(Request $r): Response
    {
        return Response::ok(['users' => $this->auth->users($r->attributes['user'])]);
    }

    public function setRole(Request $r, string $id): Response
    {
        return Response::ok(['user' => $this->auth->setRole($r->attributes['user'], (int) $id, $r->str('role', 20))]);
    }
}
