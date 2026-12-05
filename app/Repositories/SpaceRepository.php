<?php
declare(strict_types=1);

namespace App\Repositories;

use App\Core\Database;

/** Family spaces and their members. */
final class SpaceRepository
{
    /** @return array{space_id:int,role:string}|null */
    public function membership(int $userId): ?array
    {
        $row = Database::table('space_members')->where('user_id', $userId)->first(['space_id', 'role']);
        return $row ? ['space_id' => (int) $row->space_id, 'role' => (string) $row->role] : null;
    }

    /** @return list<array{id:int,name:string,role:string}> */
    public function members(int $spaceId): array
    {
        return Database::table('space_members as m')->join('users as u', 'u.id', '=', 'm.user_id')->where('m.space_id', $spaceId)
            ->orderBy('m.joined_ms')->orderBy('u.id')->get(['u.id', 'u.name', 'u.username', 'm.role'])
            ->map(fn ($r): array => ['id' => (int) $r->id, 'name' => (string) ($r->name ?: $r->username), 'role' => (string) $r->role])->all();
    }

    /** @return array{name:string,invite_code:string}|null */
    public function space(int $spaceId): ?array
    {
        $row = Database::table('spaces')->where('id', $spaceId)->first(['name', 'invite_code']);
        return $row ? ['name' => (string) $row->name, 'invite_code' => (string) $row->invite_code] : null;
    }

    public function create(string $name, string $code): int
    {
        return (int) Database::table('spaces')->insertGetId(['name' => $name, 'invite_code' => $code]);
    }

    public function findByCode(string $code): ?int
    {
        $id = Database::table('spaces')->where('invite_code', $code)->value('id');
        return $id === null ? null : (int) $id;
    }

    public function addMember(int $spaceId, int $userId, string $role): void
    {
        Database::table('space_members')->insert(['space_id' => $spaceId, 'user_id' => $userId, 'role' => $role, 'joined_ms' => EntityRepository::nowMs()]);
    }

    public function setCode(int $spaceId, string $code): void
    {
        Database::table('spaces')->where('id', $spaceId)->update(['invite_code' => $code]);
    }

    public function setRole(int $spaceId, int $userId, string $role): void
    {
        Database::table('space_members')->where('space_id', $spaceId)->where('user_id', $userId)->where('role', '<>', 'owner')->update(['role' => $role]);
    }

    public function removeMember(int $userId): void
    {
        Database::table('space_members')->where('user_id', $userId)->delete();
    }

    /** Members go with it (ON DELETE CASCADE). */
    public function delete(int $spaceId): void
    {
        Database::table('space_members')->where('space_id', $spaceId)->delete();
        Database::table('spaces')->where('id', $spaceId)->delete();
    }
}
