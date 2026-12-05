<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\{Cache, Database, HttpException, Lang, Logger, Request};
use App\Repositories\{ChangeLogRepository, EntityRepository, SettingsRepository, UserRepository};

/**
 * Accounts and sign-in. A signed token (HS256 with APP_KEY, 30 days) travels as a Bearer header
 * or in the httponly cookie p004_auth; cookie requests also need X-CSRF-Token = cookie p004_csrf.
 */
final class AuthService
{
    public const COOKIE = 'p004_auth';
    public const CSRF_COOKIE = 'p004_csrf';
    private const TTL = 86400 * 30;
    private const DEFAULT_CATEGORIES = [
        'general' => '#475569', 'work' => '#2563eb', 'family' => '#e11d48', 'health' => '#0d9488', 'study' => '#7c3aed', 'finance' => '#16a34a',
    ];

    public function __construct(
        private readonly UserRepository $users = new UserRepository(),
        private readonly SettingsRepository $settings = new SettingsRepository(),
    ) {
    }

    /** The signed-in user of this request, or null. */
    public function user(Request $r): ?array
    {
        $token = $r->bearerToken() ?? $r->cookie(self::COOKIE);
        $claims = $token ? self::verify($token) : null;
        return $claims ? $this->users->find((int) $claims['sub']) : null;
    }

    /** Cookie-authenticated writes must echo the CSRF cookie; Bearer clients are not exposed to CSRF. */
    public static function csrfValid(Request $r): bool
    {
        if ($r->bearerToken() !== null || $r->cookie(self::COOKIE) === null) {
            return true;
        }
        $cookie = (string) $r->cookie(self::CSRF_COOKIE);
        $header = (string) $r->header('X-CSRF-Token');
        return $cookie !== '' && $header !== '' && hash_equals($cookie, $header);
    }

    public function login(string $username, string $password, string $ip): array
    {
        self::limit('login', $ip, 10, 300);
        if (!self::validUsername($username) || $password === '') {
            throw new HttpException('invalid_input', 400, Lang::t('auth.credentials_required'));
        }
        $user = $this->users->findWithHash($username);
        if (!$user || !password_verify($password, $user['password_hash'])) {
            throw new HttpException('invalid_credentials', 401, Lang::t('auth.invalid_credentials'));
        }
        unset($user['password_hash']);
        return $this->signIn($user);
    }

    public function register(string $username, string $password, string $name, string $email, string $ip): array
    {
        self::limit('register', $ip, 5, 3600);
        if (!self::validUsername($username)) {
            throw new HttpException('invalid_input', 400, Lang::t('auth.username_invalid'));
        }
        if (strlen($password) < 10 || strlen($password) > 200) {
            throw new HttpException('invalid_input', 400, Lang::t('auth.password_length'));
        }
        if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            throw new HttpException('invalid_input', 400, Lang::t('auth.email_invalid'));
        }
        if ($this->users->exists($username)) {
            throw new HttpException('username_taken', 409, Lang::t('auth.username_taken'));
        }
        $id = Database::transaction(function () use ($username, $password, $name, $email): int {
            $id = $this->users->create($username, $name !== '' ? $name : $username, $email, password_hash($password, PASSWORD_BCRYPT));
            $entities = new EntityRepository($id);
            foreach (self::DEFAULT_CATEGORIES as $key => $color) {
                $entities->save('category', $key, ['label' => Lang::t('category.' . $key), 'color' => $color, 'colorClass' => 'tag-custom'], 0);
            }
            $this->settings->set($id, 'weekStartDay', 'saturday');
            return $id;
        });
        return $this->signIn((array) $this->users->find($id));
    }

    public function me(array $user): array
    {
        return ['user' => $user, 'settings' => $this->settings->all($user['id'])];
    }

    public function logout(): void
    {
        foreach ([self::COOKIE => true, self::CSRF_COOKIE => false] as $name => $httpOnly) {
            setcookie($name, '', self::cookieOptions(time() - 3600, $httpOnly));
        }
    }

    /** Local rows the server does not have yet: never overwrites or resurrects anything. */
    public function claim(array $user, array $input): int
    {
        $entities = new EntityRepository($user['id']);
        $log = new ChangeLogRepository();
        return Database::transaction(function () use ($user, $input, $entities, $log): int {
            $now = EntityRepository::nowMs();
            $claimed = 0;
            foreach (['project' => 'name', 'item' => 'title', 'client' => 'name'] as $type => $required) {
                foreach ((array) ($input[$type . 's'] ?? []) as $row) {
                    if (!is_array($row) || !SyncService::isValidId($row['id'] ?? null) || empty($row[$required])) {
                        continue;
                    }
                    $id = (string) $row['id'];
                    if ($entities->find($type, $id) !== null) {
                        continue;
                    }
                    $entities->save($type, $id, $row, $now);
                    $log->add($user['id'], $type, $id, 'create', 'offline', $row, $now);
                    $claimed++;
                }
            }
            return $claimed;
        });
    }

    public function users(array $admin): array
    {
        AccessPolicy::requireAdmin($admin);
        return $this->users->all();
    }

    public function setRole(array $admin, int $targetId, string $role): array
    {
        AccessPolicy::requireAdmin($admin);
        if ($targetId <= 0 || !in_array($role, AccessPolicy::ROLES, true)) {
            throw new HttpException('invalid_input', 400, Lang::t('auth.role_invalid'));
        }
        if ($targetId === $admin['id'] && $role !== 'admin') {
            throw new HttpException('invalid_input', 400, Lang::t('auth.admin_self_demote'));
        }
        if ($this->users->find($targetId) === null) {
            throw new HttpException('not_found', 404, Lang::t('auth.user_not_found'));
        }
        $this->users->setRole($targetId, $role);
        return (array) $this->users->find($targetId);
    }

    public static function token(array $user, ?int $now = null): string
    {
        $now ??= time();
        $head = self::b64(json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
        $body = self::b64((string) json_encode(['sub' => (int) $user['id'], 'role' => $user['role'] ?? 'user', 'iat' => $now, 'exp' => $now + self::TTL]));
        return "$head.$body." . self::b64(hash_hmac('sha256', "$head.$body", self::secret(), true));
    }

    /** @return array{sub:int,exp:int}|null */
    public static function verify(string $token): ?array
    {
        $parts = explode('.', $token);
        if (count($parts) !== 3) {
            return null;
        }
        [$head, $body, $sig] = $parts;
        if (!hash_equals(self::b64(hash_hmac('sha256', "$head.$body", self::secret(), true)), $sig)) {
            return null;
        }
        $claims = json_decode((string) base64_decode(strtr($body, '-_', '+/')), true);
        return is_array($claims) && isset($claims['sub']) && (int) ($claims['exp'] ?? 0) >= time() ? $claims : null;
    }

    /** APP_KEY signs every session; production refuses a missing or placeholder key. */
    public static function secret(): string
    {
        $key = (string) env('APP_KEY', '');
        $weak = $key === '' || str_starts_with($key, 'change-me') || strlen($key) < 32;
        if ($key === '' || ($weak && env('APP_ENV', 'development') === 'production')) {
            Logger::error('APP_KEY is missing or weak: set at least 32 random characters in .env');
            throw new HttpException('server_misconfigured', 500, Lang::t('server.config_incomplete'));
        }
        return $key;
    }

    public static function validUsername(string $username): bool
    {
        return preg_match('/^[\p{L}\p{N}_.-]{3,50}$/u', $username) === 1;
    }

    /** Fixed-window limit per client address. */
    public static function limit(string $bucket, string $ip, int $max, int $window): void
    {
        if (Cache::hit('p004:' . $bucket . ':' . hash('sha256', $ip), $window) > $max) {
            throw new HttpException('rate_limited', 429, Lang::t('server.rate_limited'));
        }
    }

    private function signIn(array $user): array
    {
        $token = self::token($user);
        setcookie(self::COOKIE, $token, self::cookieOptions(time() + self::TTL, true));
        setcookie(self::CSRF_COOKIE, self::b64(random_bytes(24)), self::cookieOptions(time() + self::TTL, false));
        return ['token' => $token, 'user' => $user, 'settings' => $this->settings->all($user['id'])];
    }

    private static function cookieOptions(int $expires, bool $httpOnly): array
    {
        $secure = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
        return ['expires' => $expires, 'path' => '/', 'secure' => $secure, 'httponly' => $httpOnly, 'samesite' => 'Lax'];
    }

    private static function b64(string $bytes): string
    {
        return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
    }
}
