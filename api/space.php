<?php
/** Family space API: GET returns the space; POST {action} changes it. */

declare(strict_types=1);

require_once __DIR__ . '/lang.php';

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/middleware.php';
require_once __DIR__ . '/authorization.php';
require_once __DIR__ . '/services/SpaceService.php';

$pdo = get_db_connection();
$user = require_auth($pdo);
require_permission($user, 'sync.use');
$userId = (int)$user['id'];
$spaces = new SpaceService($pdo);

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET') {
    json_response(['success' => true, 'space' => $spaces->details($userId)]);
}

require_request_method('POST');
require_json_request();
require_csrf();
$input = get_json_input();
$action = (string)($input['action'] ?? '');
$membership = $spaces->membership($userId);

$fail = fn (string $message, int $status = 400) => json_response(['success' => false, 'error' => $message], $status);
$requireOwner = function () use ($membership, $fail): int {
    if ($membership === null || $membership['role'] !== 'owner') {
        $fail(__('space.owner_only'), 403);
    }

    return $membership['space_id'];
};

$pdo->beginTransaction();
switch ($action) {
    case 'create':
    case 'join':
        if ($membership !== null) {
            $fail(__('space.already_member'), 409);
        }
        if ($action === 'create') {
            $spaces->create($userId, require_non_empty_string($input['name'] ?? null, 'name', 100));
        } else {
            enforce_rate_limit('space-join', 10, 300);
            if (!$spaces->join($userId, require_non_empty_string($input['code'] ?? null, 'code', 16))) {
                $fail(__('space.invite_invalid'), 404);
            }
        }
        break;

    case 'leave':
        $spaces->leave($userId);
        break;

    case 'new_code':
        $spaces->renewCode($requireOwner());
        break;

    case 'set_role':
    case 'remove':
        $spaceId = $requireOwner();
        $targetId = (int)($input['user_id'] ?? 0);
        $target = $spaces->membership($targetId);
        if ($targetId === $userId || $target === null || $target['space_id'] !== $spaceId) {
            $fail(__('space.member_not_found'), 404);
        }
        if ($action === 'remove') {
            $spaces->leave($targetId);
        } elseif (in_array($input['role'] ?? '', SpaceService::ROLES, true)) {
            $spaces->setRole($spaceId, $targetId, $input['role']);
        } else {
            $fail(__('space.role_unknown'));
        }
        break;

    default:
        $fail(__('common.unknown_action'));
}
$pdo->commit();

json_response(['success' => true, 'space' => $spaces->details($userId)]);
