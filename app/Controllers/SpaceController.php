<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\{Request, Response};
use App\Services\{AccessPolicy, SpaceService};

final class SpaceController
{
    public function show(Request $r): Response
    {
        AccessPolicy::require($r->attributes['user'], 'sync.use');
        return Response::ok(['space' => (new SpaceService())->details($r->attributes['user']['id'])]);
    }

    public function act(Request $r): Response
    {
        AccessPolicy::require($r->attributes['user'], 'sync.use');
        return Response::ok(['space' => (new SpaceService())->act($r->attributes['user']['id'], $r->json(), $r->ip())]);
    }
}
