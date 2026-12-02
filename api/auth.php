<?php
/**
 * Studio Planner - Authentication API
 * Endpoints: /api/auth/login, /api/auth/register, /api/auth/me, /api/auth/logout, /api/auth/claim_local_data
 */

declare(strict_types=1);

require_once __DIR__ . '/lang.php';

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/middleware.php';
require_once __DIR__ . '/services/SyncService.php';
require_once __DIR__ . '/repositories/EntityRepository.php';
require_once __DIR__ . '/authorization.php';

$pdo = get_db_connection();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = $_GET['action'] ?? '';

if (!$action && isset($_SERVER['PATH_INFO'])) {
    $action = trim($_SERVER['PATH_INFO'], '/');
}

switch ($action) {
    case 'login':
        require_request_method('POST');
        require_json_request();
        enforce_rate_limit('auth-login', 10, 300);
        $input = get_json_input();
        $username = trim($input['username'] ?? '');
        $password = (string)($input['password'] ?? '');

        if (!validate_username($username) || !$password) {
            json_response(['success' => false, 'error' => __('auth.credentials_required')], 400);
        }

        $stmt = $pdo->prepare('SELECT id, username, name, email, password_hash, role FROM users WHERE username = ? LIMIT 1');
        $stmt->execute([$username]);
        $user = $stmt->fetch();

        if (!$user || !password_verify($password, $user['password_hash'])) {
            json_response(['success' => false, 'error' => __('auth.invalid_credentials')], 401);
        }

        $token = generate_token($user);
        set_auth_cookie($token);

        // Fetch user settings
        $stmtSettings = $pdo->prepare('SELECT setting_key, setting_value FROM user_settings WHERE user_id = ?');
        $stmtSettings->execute([$user['id']]);
        $settingsRows = $stmtSettings->fetchAll();
        $settings = [];
        foreach ($settingsRows as $row) {
            $settings[$row['setting_key']] = $row['setting_value'];
        }

        json_response([
            'success' => true,
            'message' => __('auth.login_ok'),
            'token'   => $token,
            'user'    => [
                'id'       => (int)$user['id'],
                'username' => $user['username'],
                'name'     => $user['name'] ?: $user['username'],
                'email'    => $user['email'] ?? '',
                'role'     => $user['role']
            ],
            'settings' => $settings
        ]);
        break;

    case 'register':
        require_request_method('POST');
        require_json_request();
        enforce_rate_limit('auth-register', 5, 3600);
        $input = get_json_input();
        $username = trim($input['username'] ?? '');
        $password = (string)($input['password'] ?? '');
        $name     = trim($input['name'] ?? $username);
        $email    = trim($input['email'] ?? '');

        if (!validate_username($username)) {
            json_response(['success' => false, 'error' => __('auth.username_invalid')], 400);
        }
        if (!$password || strlen($password) < 10 || strlen($password) > 200) {
            json_response(['success' => false, 'error' => __('auth.password_length')], 400);
        }
        if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            json_response(['success' => false, 'error' => __('auth.email_invalid')], 400);
        }

        // Check if username exists
        $stmt = $pdo->prepare('SELECT id FROM users WHERE username = ? LIMIT 1');
        $stmt->execute([$username]);
        if ($stmt->fetch()) {
            json_response(['success' => false, 'error' => __('auth.username_taken')], 409);
        }

        $hash = password_hash($password, PASSWORD_BCRYPT);
        $stmtInsert = $pdo->prepare('INSERT INTO users (username, name, email, password_hash, role) VALUES (?, ?, ?, ?, "user")');
        $stmtInsert->execute([$username, $name, $email, $hash]);
        $newUserId = (int)$pdo->lastInsertId();

        // Seed default categories for this user
        $defaultCategories = [
            ['general', __('category.general'), '#475569', 'tag-custom', ''],
            ['work', __('category.work'), '#2563eb', 'tag-custom', ''],
            ['family', __('category.family'), '#e11d48', 'tag-custom', ''],
            ['health', __('category.health'), '#0d9488', 'tag-custom', ''],
            ['study', __('category.study'), '#7c3aed', 'tag-custom', ''],
            ['finance', __('category.finance'), '#16a34a', 'tag-custom', ''],
        ];
        $stmtCat = $pdo->prepare('INSERT INTO categories (id, user_id, label, color, colorClass, icon) VALUES (?, ?, ?, ?, ?, ?)');
        foreach ($defaultCategories as $cat) {
            $stmtCat->execute([$cat[0], $newUserId, $cat[1], $cat[2], $cat[3], $cat[4]]);
        }

        $stmtSet = $pdo->prepare('INSERT INTO user_settings (user_id, setting_key, setting_value) VALUES (?, "weekStartDay", "saturday")');
        $stmtSet->execute([$newUserId]);

        $user = [
            'id'       => $newUserId,
            'username' => $username,
            'name'     => $name,
            'email'    => $email,
            'role'     => 'user'
        ];
        $token = generate_token($user);
        set_auth_cookie($token);

        json_response([
            'success' => true,
            'message' => __('auth.register_ok'),
            'token'   => $token,
            'user'    => $user,
            'settings' => ['weekStartDay' => 'saturday', 'theme' => 'auto']
        ], 201);
        break;

    case 'claim_local_data':
        // Claim & Associate offline data to the registered user
        require_request_method('POST');
        require_json_request(5 * 1024 * 1024);
        require_csrf();
        $user = require_auth($pdo);
        $userId = (int)$user['id'];
        $input = get_json_input();
        $nowMs = (int)(microtime(true) * 1000);
        $claimedCount = 0;

        // Only rows the server does not have yet: never overwrite or resurrect.
        $repository = new EntityRepository($pdo, $userId);
        $pdo->beginTransaction();
        foreach (['project' => 'name', 'item' => 'title', 'client' => 'name'] as $type => $required) {
            $rows = $input[$type . 's'] ?? [];
            foreach (is_array($rows) ? $rows : [] as $row) {
                if (!is_array($row) || !SyncService::isValidId($row['id'] ?? null) || empty($row[$required])) continue;
                $id = (string)$row['id'];
                if ($repository->find($type, $id) !== null) continue;
                $repository->save($type, $id, $row, $nowMs);
                log_change($pdo, $userId, $type, $id, 'create', 'offline', $row, $nowMs, 'applied');
                $claimedCount++;
            }
        }
        $pdo->commit();

        json_response([
            'success'       => true,
            'message'       => __('auth.claim_ok'),
            'claimed_count' => $claimedCount
        ]);
        break;

    case 'me':
        $user = require_auth($pdo);
        $stmtSettings = $pdo->prepare('SELECT setting_key, setting_value FROM user_settings WHERE user_id = ?');
        $stmtSettings->execute([$user['id']]);
        $settingsRows = $stmtSettings->fetchAll();
        $settings = [];
        foreach ($settingsRows as $row) {
            $settings[$row['setting_key']] = $row['setting_value'];
        }

        json_response([
            'success' => true,
            'user'    => $user,
            'settings' => $settings
        ]);
        break;

    case 'update_role':
        require_request_method('POST');
        require_json_request();
        require_csrf();
        $admin = require_auth($pdo);
        require_role($admin, ['admin']);
        $input = get_json_input();
        $targetUserId = (int)($input['user_id'] ?? 0);
        $newRole = (string)($input['role'] ?? '');
        $allowedRoles = ['admin', 'manager', 'editor', 'viewer', 'user'];

        if ($targetUserId <= 0 || !in_array($newRole, $allowedRoles, true)) {
            json_response(['success' => false, 'error' => __('auth.role_invalid')], 400);
        }
        if ($targetUserId === (int)$admin['id'] && $newRole !== 'admin') {
            json_response(['success' => false, 'error' => __('auth.admin_self_demote')], 400);
        }

        $stmtTarget = $pdo->prepare('SELECT id, username, name, email, role FROM users WHERE id = ? LIMIT 1');
        $stmtTarget->execute([$targetUserId]);
        $target = $stmtTarget->fetch();
        if (!$target) {
            json_response(['success' => false, 'error' => __('auth.user_not_found')], 404);
        }

        $stmtUpdate = $pdo->prepare('UPDATE users SET role = ? WHERE id = ?');
        $stmtUpdate->execute([$newRole, $targetUserId]);
        $target['role'] = $newRole;
        json_response(['success' => true, 'user' => $target]);
        break;

    case 'list_users':
        require_request_method('GET');
        $admin = require_auth($pdo);
        require_role($admin, ['admin']);
        $stmtUsers = $pdo->query('SELECT id, username, name, email, role, created_at FROM users ORDER BY id ASC');
        json_response(['success' => true, 'users' => $stmtUsers->fetchAll()]);
        break;

    case 'logout':
        clear_auth_cookie();
        json_response([
            'success' => true,
            'message' => __('auth.logout_ok')
        ]);
        break;

    default:
        json_response(['success' => false, 'error' => __('common.unknown_action')], 404);
        break;
}
