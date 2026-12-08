<?php
// Every route of the app. Handlers: [Controller::class, 'method'].
declare(strict_types=1);

use App\Controllers\{AuthController, HealthController, PageController, PushController, SpaceController, SyncController};
use App\Core\{Request, Response, Router};
use App\Middleware\{Localize, RequireAuth};
use App\Services\SchemaService;

return static function (Router $r): void {
    (new SchemaService())->ensure();   // creates/updates tables on the first request after an upload (no SSH needed)

    $r->notFound(fn (Request $req): Response => $req->wantsJson()
        ? Response::error('not_found', '', 404)
        : Response::view('pages/error', ['status' => 404, 'code' => 'not_found'], 404));

    $r->group('', [Localize::class], function (Router $r): void {
        foreach (array_keys(PageController::PAGES) as $path) {
            $r->get($path, [PageController::class, 'show']);
        }

        $r->get('/api/health', [HealthController::class, 'show']);
        // Accounts live in TAM: /auth/login sends the browser there, /auth/callback brings it back.
        $r->get('/auth/login', [AuthController::class, 'login']);
        $r->get('/auth/callback', [AuthController::class, 'callback']);
        $r->post('/api/auth/logout', [AuthController::class, 'logout']);

        $r->group('/api', [RequireAuth::class], function (Router $r): void {
            $r->get('/auth/me', [AuthController::class, 'me']);
            $r->post('/auth/claim', [AuthController::class, 'claim']);
            $r->get('/users', [AuthController::class, 'users']);
            $r->post('/users/{id}/role', [AuthController::class, 'setRole']);

            $r->post('/sync', [SyncController::class, 'sync']);
            $r->post('/sync/resolve', [SyncController::class, 'resolve']);
            $r->get('/change-log', [SyncController::class, 'changeLog']);

            $r->get('/space', [SpaceController::class, 'show']);
            $r->post('/space', [SpaceController::class, 'act']);
            $r->get('/push', [PushController::class, 'show']);
            $r->post('/push', [PushController::class, 'act']);
        });
    });
};
