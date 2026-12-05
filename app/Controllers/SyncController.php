<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\{Request, Response};
use App\Services\{ChangeLogService, SyncService};

final class SyncController
{
    public function sync(Request $r): Response
    {
        return Response::ok((new SyncService())->sync($r->attributes['user'], $r->json()));
    }

    public function resolve(Request $r): Response
    {
        return Response::ok((new SyncService())->resolve($r->attributes['user'], $r->int('conflict_id'), $r->str('resolution', 20)));
    }

    public function changeLog(Request $r): Response
    {
        return Response::ok((new ChangeLogService())->page($r->attributes['user'], $r->query));
    }
}
