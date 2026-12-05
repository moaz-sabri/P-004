<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\HttpException;
use App\Core\Lang;

/** Which account role may do what. */
final class AccessPolicy
{
    public const ROLES = ['admin', 'manager', 'editor', 'viewer', 'user'];
    private const EDIT = ['projects.view', 'projects.manage', 'items.view', 'items.manage', 'clients.view', 'clients.manage', 'sync.use', 'audit.view'];
    private const PERMISSIONS = [
        'admin' => ['*'],
        'manager' => self::EDIT,
        'editor' => self::EDIT,
        'user' => self::EDIT,
        'viewer' => ['projects.view', 'items.view', 'clients.view', 'sync.use'],
    ];

    public static function has(array $user, string $permission): bool
    {
        $granted = self::PERMISSIONS[(string) ($user['role'] ?? '')] ?? [];
        return in_array('*', $granted, true) || in_array($permission, $granted, true);
    }

    public static function require(array $user, string $permission): void
    {
        if (!self::has($user, $permission)) {
            throw new HttpException('forbidden', 403, Lang::t('authz.forbidden'));
        }
    }

    public static function requireAdmin(array $user): void
    {
        if (($user['role'] ?? '') !== 'admin') {
            throw new HttpException('forbidden', 403, Lang::t('authz.role_forbidden'));
        }
    }
}
