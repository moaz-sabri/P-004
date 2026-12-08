<?php
declare(strict_types=1);

namespace App\Repositories;

use App\Models\User;

/** Accounts live in TAM; this table keeps the TAM id, the plan key, the TAM session and the project role. */
final class UserRepository
{
    private const PUBLIC = ['id', 'username', 'name', 'email', 'role', 'plan'];

    /** @return array{id:int,username:string,name:string,email:string,role:string,plan:string}|null */
    public function find(int $id): ?array
    {
        $user = User::query()->find($id, self::PUBLIC);
        return $user ? self::shape($user->toArray()) : null;
    }

    public function findByTamUid(string $tamUid): ?array
    {
        $user = User::query()->where('tam_uid', $tamUid)->first(self::PUBLIC);
        return $user ? self::shape($user->toArray()) : null;
    }

    /** @return array{refresh:?string,checked_at:int} */
    public function tamSession(int $id): array
    {
        $row = User::query()->find($id, ['tam_refresh', 'tam_checked_at']);
        return ['refresh' => $row?->getAttribute('tam_refresh') ?: null, 'checked_at' => (int) ($row?->getAttribute('tam_checked_at') ?? 0)];
    }

    /** First TAM account on this project becomes its admin. */
    public function createFromTam(string $tamUid, string $name, string $plan): int
    {
        $role = User::query()->where('role', 'admin')->whereNotNull('tam_uid')->exists() ? 'user' : 'admin';
        return (int) User::query()->create([
            'tam_uid' => $tamUid,
            'username' => 'u' . substr(hash('sha256', $tamUid), 0, 12),
            'name' => $name,
            'email' => '',
            'password_hash' => '',
            'role' => $role,
            'plan' => $plan,
        ])->getKey();
    }

    public function saveTamSession(int $id, ?string $refresh, ?string $name = null, ?string $plan = null): void
    {
        $data = ['tam_refresh' => $refresh, 'tam_checked_at' => time()];
        if ($name !== null && $name !== '') {
            $data['name'] = $name;
        }
        if ($plan !== null && $plan !== '') {
            $data['plan'] = $plan;
        }
        User::query()->whereKey($id)->update($data);
    }

    /**
     * Claims the right to renew the TAM session. Refresh tokens rotate, so two parallel
     * requests must not both spend the same one (the loser would end a valid session).
     */
    public function claimRenewal(int $id, int $seenCheckedAt): bool
    {
        return User::query()->whereKey($id)->where('tam_checked_at', $seenCheckedAt)->update(['tam_checked_at' => time()]) === 1;
    }

    public function setRole(int $id, string $role): void
    {
        User::query()->whereKey($id)->update(['role' => $role]);
    }

    public function all(): array
    {
        return User::query()->whereNotNull('tam_uid')->orderBy('id')->get([...self::PUBLIC, 'created_at'])->toArray();
    }

    private static function shape(array $u): array
    {
        return ['id' => (int) $u['id'], 'username' => (string) $u['username'], 'name' => (string) ($u['name'] ?: $u['username']),
            'email' => (string) ($u['email'] ?? ''), 'role' => (string) $u['role'], 'plan' => (string) ($u['plan'] ?? 'user')];
    }
}
