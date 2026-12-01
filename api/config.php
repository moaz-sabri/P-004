<?php
/**
 * Studio Planner - Backend API Configuration & Helpers
 * PHP 8.4+ / MySQL PDO (Self-Healing, Multi-Environment & Auto-Migrating)
 */

declare(strict_types=1);

error_reporting(E_ALL);
ini_set('display_errors', '0');

// Set JSON and Security Headers
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: SAMEORIGIN');
header('X-XSS-Protection: 0');
header('Referrer-Policy: strict-origin-when-cross-origin');
header('Permissions-Policy: camera=(), microphone=(), geolocation=()');

// CORS is opt-in. Same-origin deployments do not need it at all.
$requestOrigin = $_SERVER['HTTP_ORIGIN'] ?? '';
$allowedOrigins = array_filter(array_map('trim', explode(',', get_env_var('ALLOWED_ORIGINS', ''))));
if ($requestOrigin !== '' && in_array($requestOrigin, $allowedOrigins, true)) {
    header("Access-Control-Allow-Origin: {$requestOrigin}");
    header('Vary: Origin');
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Max-Age: 86400');
}

$requestMethod = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($requestMethod === 'OPTIONS') {
    if ($requestOrigin !== '' && in_array($requestOrigin, $allowedOrigins, true) && isset($_SERVER['HTTP_ACCESS_CONTROL_REQUEST_METHOD'])) {
        header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
    }
    if (isset($_SERVER['HTTP_ACCESS_CONTROL_REQUEST_HEADERS'])) {
        header("Access-Control-Allow-Headers: {$_SERVER['HTTP_ACCESS_CONTROL_REQUEST_HEADERS']}");
    }
    exit(0);
}

// Load Environment Configuration from .env if present
function get_env_var(string $key, string $default = ''): string {
    $val = getenv($key);
    if ($val !== false && $val !== '') {
        return $val;
    }
    static $envFileVars = null;
    if ($envFileVars === null) {
        $envFileVars = [];
        $envPath = __DIR__ . '/../.env';
        if (file_exists($envPath)) {
            $lines = file($envPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
            foreach ($lines as $line) {
                $line = trim($line);
                if ($line === '' || str_starts_with($line, '#')) continue;
                $parts = explode('=', $line, 2);
                if (count($parts) === 2) {
                    $envFileVars[trim($parts[0])] = trim($parts[1], " \t\n\r\0\x0B\"'");
                }
            }
        }
    }
    return $envFileVars[$key] ?? $default;
}

function is_production(): bool {
    return strtolower(get_env_var('APP_ENV', 'development')) === 'production';
}

function assert_production_secrets(): void {
    if (!is_production()) return;
    $weakValues = [
        'studio_secure_pass_2026',
        'studio_root_pass_2026',
        'studio_secret_key_change_in_production_894872918237',
        'replace-with-a-long-random-password',
        'replace-with-a-different-long-random-password',
        'replace-with-at-least-32-random-characters',
    ];
    foreach (['DB_PASSWORD', 'DB_ROOT_PASSWORD', 'AUTH_SECRET'] as $key) {
        $value = get_env_var($key, '');
        if ($value === '' || in_array($value, $weakValues, true) || ($key === 'AUTH_SECRET' && strlen($value) < 32)) {
            json_response(['success' => false, 'error' => 'إعدادات الأسرار غير صالحة لبيئة الإنتاج.'], 500);
        }
    }
}

// Ensure database schema exists. Runs DDL only when something is actually missing.
function auto_migrate_schema(PDO $pdo): void {
    $primaryKeySize = static function (string $table) use ($pdo): int {
        $stmt = $pdo->prepare('SELECT COUNT(*) FROM information_schema.statistics
            WHERE table_schema = DATABASE() AND table_name = ? AND index_name = "PRIMARY"');
        $stmt->execute([$table]);
        return (int)$stmt->fetchColumn();
    };

    if ($primaryKeySize('users') === 0) {
        $sql = (string)file_get_contents(__DIR__ . '/../docker/mysql/init.sql');
        // The target database comes from DB_NAME, not from the script.
        $sql = preg_replace('/^(CREATE DATABASE|USE)\b[^;]*;/mi', '', $sql);
        foreach (array_filter(array_map('trim', preg_split('/;\s*$/m', $sql))) as $statement) {
            $pdo->exec($statement);
        }
    }

    $column = $pdo->query('SELECT COUNT(*) FROM information_schema.columns
        WHERE table_schema = DATABASE() AND table_name = "change_log" AND column_name = "operation_id"');
    if ((int)$column->fetchColumn() === 0) {
        $pdo->exec('ALTER TABLE change_log ADD COLUMN operation_id VARCHAR(64) NULL,
            ADD UNIQUE KEY uq_log_operation (user_id, operation_id)');
    }

    // Edit time reported by the client, used to detect stale changes.
    foreach (['projects', 'items', 'clients', 'categories'] as $table) {
        $stmt = $pdo->prepare('SELECT COUNT(*) FROM information_schema.columns
            WHERE table_schema = DATABASE() AND table_name = ? AND column_name = "client_ts"');
        $stmt->execute([$table]);
        if ((int)$stmt->fetchColumn() === 0) {
            $pdo->exec("ALTER TABLE `{$table}` ADD COLUMN client_ts BIGINT NOT NULL DEFAULT 0");
        }
    }

    // Item type (task or appointment) and cancellation.
    $itemColumns = [
        'type' => "VARCHAR(20) NOT NULL DEFAULT 'task'",
        'cancelled' => 'TINYINT(1) NOT NULL DEFAULT 0',
    ];
    foreach ($itemColumns as $name => $definition) {
        $stmt = $pdo->prepare('SELECT COUNT(*) FROM information_schema.columns
            WHERE table_schema = DATABASE() AND table_name = "items" AND column_name = ?');
        $stmt->execute([$name]);
        if ((int)$stmt->fetchColumn() === 0) {
            $pdo->exec("ALTER TABLE items ADD COLUMN `{$name}` {$definition}");
        }
    }

    // Entity ids are generated by clients, so they are only unique per user.
    foreach (['projects', 'items', 'clients', 'categories'] as $table) {
        if ($primaryKeySize($table) === 1) {
            $pdo->exec("ALTER TABLE `{$table}` DROP PRIMARY KEY, ADD PRIMARY KEY (id, user_id)");
        }
    }
}

// Database Connection Factory: only the configured account is ever used.
function get_db_connection(): PDO {
    static $pdo = null;
    if ($pdo !== null) {
        return $pdo;
    }

    assert_production_secrets();
    $host   = get_env_var('DB_HOST', 'db');
    $port   = get_env_var('DB_PORT', '3306');
    $dbName = get_env_var('DB_NAME', 'studio_planner');

    // Running outside the Docker network: the "db" service name will not resolve.
    if ($host === 'db' && gethostbyname('db') === 'db') {
        $host = '127.0.0.1';
    }

    try {
        $connection = new PDO(
            "mysql:host={$host};port={$port};dbname={$dbName};charset=utf8mb4",
            get_env_var('DB_USER', 'studio_user'),
            get_env_var('DB_PASSWORD', ''),
            [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES   => false,
                PDO::ATTR_TIMEOUT            => 3,
            ]
        );
        auto_migrate_schema($connection);
        return $pdo = $connection;
    } catch (PDOException $e) {
        error_log('[Studio Planner] Database setup failed: ' . $e->getMessage());
        json_response(['success' => false, 'error' => 'تعذر الاتصال بالخدمة حالياً. يرجى المحاولة لاحقاً.'], 500);
    }
}

// JSON Output Helper
function json_response(array $data, int $statusCode = 200): never {
    http_response_code($statusCode);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

// Get Request JSON Body
function get_json_input(): array {
    $raw = file_get_contents('php://input');
    if (!$raw) return [];
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}

/**
 * Lightweight per-IP rate limiter for authentication endpoints.
 * It intentionally uses the local temp directory so it works without an
 * additional database table in the first deployment. Replace with Redis or
 * a shared store when running multiple PHP replicas.
 */
function enforce_rate_limit(string $bucket, int $limit = 10, int $windowSeconds = 300): void {
    $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
    $key = hash('sha256', $bucket . '|' . $ip);
    $file = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . 'studio-rate-' . $key . '.json';
    $now = time();
    $state = ['started_at' => $now, 'count' => 0];

    if (is_file($file)) {
        $decoded = json_decode((string)@file_get_contents($file), true);
        if (is_array($decoded) && isset($decoded['started_at'], $decoded['count'])) {
            $state = $decoded;
        }
    }

    if (($now - (int)$state['started_at']) >= $windowSeconds) {
        $state = ['started_at' => $now, 'count' => 0];
    }

    $state['count'] = (int)$state['count'] + 1;
    @file_put_contents($file, json_encode($state), LOCK_EX);

    if ($state['count'] > $limit) {
        header('Retry-After: ' . max(1, $windowSeconds - ($now - (int)$state['started_at'])));
        json_response(['success' => false, 'error' => 'تم تجاوز عدد المحاولات. يرجى المحاولة لاحقاً.'], 429);
    }
}

function validate_username(string $username): bool {
    return (bool)preg_match('/^[\p{L}\p{N}_.-]{3,50}$/u', $username);
}

// Signing key is mandatory in every environment: there is no built-in fallback.
function auth_secret(): string {
    $secret = get_env_var('AUTH_SECRET');
    if ($secret === '') {
        error_log('[Studio Planner] AUTH_SECRET is not set.');
        json_response(['success' => false, 'error' => 'إعدادات الخادم غير مكتملة.'], 500);
    }
    return $secret;
}

// Secure Token Generator (HMAC-SHA256)
function generate_token(array $user): string {
    assert_production_secrets();
    $secret = auth_secret();
    $header = base64_encode(json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
    $payloadData = [
        'sub'      => $user['id'],
        'username' => $user['username'],
        'name'     => $user['name'] ?? '',
        'role'     => $user['role'] ?? 'user',
        'iat'      => time(),
        'exp'      => time() + (86400 * 30),
    ];
    $payload = base64_encode(json_encode($payloadData));
    $signature = hash_hmac('sha256', "{$header}.{$payload}", $secret, true);
    $sigBase64 = str_replace(['+', '/', '='], ['-', '_', ''], base64_encode($signature));
    return "{$header}.{$payload}.{$sigBase64}";
}

function set_auth_cookie(string $token): void {
    setcookie('studio_auth', $token, [
        'expires' => time() + (86400 * 30),
        'path' => '/',
        'secure' => (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off'),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    $csrf = rtrim(strtr(base64_encode(random_bytes(24)), '+/', '-_'), '=');
    setcookie('studio_csrf', $csrf, [
        'expires' => time() + (86400 * 30), 'path' => '/',
        'secure' => (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off'),
        'httponly' => false, 'samesite' => 'Lax',
    ]);
}

function clear_auth_cookie(): void {
    setcookie('studio_auth', '', [
        'expires' => time() - 3600,
        'path' => '/',
        'secure' => (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off'),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    setcookie('studio_csrf', '', ['expires' => time() - 3600, 'path' => '/', 'samesite' => 'Lax']);
}

// Validate Token and Extract User
function verify_token(string $token): ?array {
    $parts = explode('.', $token);
    if (count($parts) !== 3) return null;
    [$header, $payload, $sig] = $parts;

    assert_production_secrets();
    $secret = auth_secret();
    $expectedSig = hash_hmac('sha256', "{$header}.{$payload}", $secret, true);
    $expectedSigBase64 = str_replace(['+', '/', '='], ['-', '_', ''], base64_encode($expectedSig));

    if (!hash_equals($expectedSigBase64, $sig)) {
        return null;
    }

    $payloadJson = base64_decode($payload);
    $data = json_decode($payloadJson, true);
    if (!$data || !isset($data['sub']) || ($data['exp'] ?? 0) < time()) {
        return null;
    }
    return $data;
}

// Get Current Authenticated User
function get_auth_user(PDO $pdo): ?array {
    $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
    if (!$authHeader && function_exists('apache_request_headers')) {
        $headers = apache_request_headers();
        $authHeader = $headers['Authorization'] ?? $headers['authorization'] ?? '';
    }

    $token = '';
    if (preg_match('/Bearer\s+(.*)$/i', $authHeader, $matches)) {
        $token = trim($matches[1]);
    } elseif (!empty($_COOKIE['studio_auth'])) {
        $token = (string)$_COOKIE['studio_auth'];
    }

    if ($token !== '') {
        $tokenData = verify_token($token);
        if ($tokenData && isset($tokenData['sub'])) {
            $stmt = $pdo->prepare('SELECT id, username, name, email, role FROM users WHERE id = ? LIMIT 1');
            $stmt->execute([$tokenData['sub']]);
            $user = $stmt->fetch();
            if ($user) return $user;
        }
    }

    return null;
}

// Require Auth Guard
function require_auth(PDO $pdo): array {
    $user = get_auth_user($pdo);
    if (!$user) {
        json_response([
            'success' => false,
            'auth_required' => true,
            'error'   => 'يجب تسجيل الدخول أولاً للعمل أونلاين والمزامنة السحابية. العمل بدون حساب متاح فقط في الوضع المحلي (أوفلاين).'
        ], 401);
    }
    return $user;
}

// Audit Log Helper
function log_change(
    PDO $pdo,
    int $userId,
    string $entityType,
    string $entityId,
    string $action,
    string $source,
    ?array $payload,
    int $clientTimestamp,
    string $status = 'applied',
    ?array $conflictDetails = null,
    ?string $operationId = null
): int {
    $stmt = $pdo->prepare('
        INSERT INTO change_log 
        (user_id, entity_type, entity_id, action, source, payload, client_timestamp, status, conflict_details, operation_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ');
    $stmt->execute([
        $userId,
        $entityType,
        $entityId,
        $action,
        $source === 'offline' ? 'offline' : 'online',
        $payload ? json_encode($payload, JSON_UNESCAPED_UNICODE) : null,
        $clientTimestamp,
        $status,
        $conflictDetails ? json_encode($conflictDetails, JSON_UNESCAPED_UNICODE) : null,
        $operationId
    ]);
    return (int)$pdo->lastInsertId();
}
