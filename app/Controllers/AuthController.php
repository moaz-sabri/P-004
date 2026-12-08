<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\{HttpException, Lang, Logger, Request, Response};
use App\Middleware\RequireAuth;
use App\Services\AuthService;

final class AuthController
{
    public function __construct(private readonly AuthService $auth = new AuthService())
    {
    }

    /** GET /auth/login → TAM sign-in page. */
    public function login(Request $r): Response
    {
        try {
            return Response::redirect($this->auth->loginUrl());
        } catch (HttpException $e) {
            return Response::redirect(url('/') . '?auth_error=' . rawurlencode($e->errorCode));
        }
    }

    /** GET /auth/callback?code&state → back from TAM. */
    public function callback(Request $r): Response
    {
        if ($r->str('error', 50) !== '') {
            return Response::redirect(url('/') . '?auth_error=denied');
        }
        try {
            $this->auth->completeLogin($r->str('code', 200), $r->str('state', 200), $r->cookie(AuthService::STATE_COOKIE), $r->ip());
        } catch (HttpException $e) {
            Logger::error('TAM callback failed: ' . $e->errorCode . ' (state cookie ' . ($r->cookie(AuthService::STATE_COOKIE) === null ? 'missing' : 'present') . ')');
            return Response::redirect(url('/') . '?auth_error=' . rawurlencode($e->errorCode));
        } catch (\Throwable $e) {
            Logger::error('TAM callback crashed: ' . $e->getMessage());
            throw $e;
        }
        return Response::redirect(url('/') . '?signed_in=1');
    }

    public function logout(Request $r): Response
    {
        $this->auth->logout($this->auth->user($r));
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
