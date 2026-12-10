<?php
declare(strict_types=1);

namespace App\Repositories;

use App\Models\User;

/** Accounts live in MS; this table keeps the MS id, the plan key, the MS session and the project role. */
final class UserRepository
{
    private const PUBLIC = ['id', 'username', 'name', 'email', 'role', 'plan'];

    /** @return array{id:int,username:string,name:string,email:string,role:string,plan:string}|null */
    public function find(int $id): ?array
    {
        $user = User::query()->find($id, self::PUBLIC);
        return $user ? self::shape($user->toArray()) : null;
    }

    public function findByMsUid(string $msUid): ?array
    {
        $user = User::query()->where('ms_uid', $msUid)->first(self::PUBLIC);
        return $user ? self::shape($user->toArray()) : null;
    }

    /** @return array{refresh:?string,checked_at:int} */
    public function msSession(int $id): array
    {
        $row = User::query()->find($id, ['ms_refresh', 'ms_checked_at']);
        return ['refresh' => $row?->getAttribute('ms_refresh') ?: null, 'checked_at' => (int) ($row?->getAttribute('ms_checked_at') ?? 0)];
    }

    /** First MS account on this project becomes its admin. */
    public function createFromMs(string $msUid, string $name, string $plan): int
    {
        $role = User::query()->where('role', 'admin')->whereNotNull('ms_uid')->exists() ? 'user' : 'admin';
        return (int) User::query()->create([
            'ms_uid' => $msUid,
            'username' => 'u' . substr(hash('sha256', $msUid), 0, 12),
            'name' => $name,
            'email' => '',
            'password_hash' => '',
            'role' => $role,
            'plan' => $plan,
        ])->getKey();
    }

    public function saveMsSession(int $id, ?string $refresh, ?string $name = null, ?string $plan = null): void
    {
        $data = ['ms_refresh' => $refresh, 'ms_checked_at' => time()];
        if ($name !== null && $name !== '') {
            $data['name'] = $name;
        }
        if ($plan !== null && $plan !== '') {
            $data['plan'] = $plan;
        }
        User::query()->whereKey($id)->update($data);
    }

    /**
     * Claims the right to renew the MS session. Refresh tokens rotate, so two parallel
     * requests must not both spend the same one (the loser would end a valid session).
     */
    public function claimRenewal(int $id, int $seenCheckedAt): bool
    {
        return User::query()->whereKey($id)->where('ms_checked_at', $seenCheckedAt)->update(['ms_checked_at' => time()]) === 1;
    }

    public function setRole(int $id, string $role): void
    {
        User::query()->whereKey($id)->update(['role' => $role]);
    }

    public function all(): array
    {
        return User::query()->whereNotNull('ms_uid')->orderBy('id')->get([...self::PUBLIC, 'created_at'])->toArray();
    }

    private static function shape(array $u): array
    {
        return ['id' => (int) $u['id'], 'username' => (string) $u['username'], 'name' => (string) ($u['name'] ?: $u['username']),
            'email' => (string) ($u['email'] ?? ''), 'role' => (string) $u['role'], 'plan' => (string) ($u['plan'] ?? 'user')];
    }
}
