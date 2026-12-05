<?php
declare(strict_types=1);

namespace App\Repositories;

use App\Models\User;

final class UserRepository
{
    private const PUBLIC = ['id', 'username', 'name', 'email', 'role'];

    /** @return array{id:int,username:string,name:string,email:string,role:string}|null */
    public function find(int $id): ?array
    {
        $user = User::query()->find($id, self::PUBLIC);
        return $user ? self::shape($user->toArray()) : null;
    }

    /** With the password hash, for signing in only. */
    public function findWithHash(string $username): ?array
    {
        $user = User::query()->where('username', $username)->first([...self::PUBLIC, 'password_hash']);
        return $user ? self::shape($user->toArray()) + ['password_hash' => (string) $user->getAttribute('password_hash')] : null;
    }

    public function exists(string $username): bool
    {
        return User::query()->where('username', $username)->exists();
    }

    public function create(string $username, string $name, string $email, string $hash): int
    {
        return (int) User::query()->create(['username' => $username, 'name' => $name, 'email' => $email, 'password_hash' => $hash, 'role' => 'user'])->getKey();
    }

    public function setRole(int $id, string $role): void
    {
        User::query()->whereKey($id)->update(['role' => $role]);
    }

    public function all(): array
    {
        return User::query()->orderBy('id')->get([...self::PUBLIC, 'created_at'])->toArray();
    }

    private static function shape(array $u): array
    {
        return ['id' => (int) $u['id'], 'username' => (string) $u['username'], 'name' => (string) ($u['name'] ?: $u['username']),
            'email' => (string) ($u['email'] ?? ''), 'role' => (string) $u['role']];
    }
}
