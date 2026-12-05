<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\{Request, Response};
use App\Services\PushService;

final class PushController
{
    public function show(Request $r): Response
    {
        return Response::ok((new PushService())->status($r->attributes['user']));
    }

    public function act(Request $r): Response
    {
        return Response::ok((new PushService())->act($r->attributes['user'], $r->json(), $r->ip()));
    }
}
