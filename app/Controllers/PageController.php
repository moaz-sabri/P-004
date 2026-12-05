<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\{Request, Response};

/** The app pages: server-rendered shells that the client fills from local data (and caches for offline use). */
final class PageController
{
    /** URL => template in templates/pages. */
    public const PAGES = ['/' => 'index', '/projects' => 'projects', '/kanban' => 'kanban', '/entities' => 'entities', '/settings' => 'settings', '/guide' => 'guide'];

    public function show(Request $r): Response
    {
        return Response::view('pages/' . self::PAGES[$r->path]);
    }
}
