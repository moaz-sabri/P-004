<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\{Database, Logger, Response};

/** Used by the client to tell "offline" from "server down". */
final class HealthController
{
    public function show(): Response
    {
        try {
            Database::pdo()->query('SELECT 1');
            return Response::ok(['status' => 'healthy', 'time' => date('c')]);
        } catch (\Throwable $e) {
            Logger::error('Health check failed: ' . $e->getMessage());
            return Response::error('unavailable', '', 503);
        }
    }
}
