<?php

declare(strict_types=1);

/** Family space membership and what each role may do. */
final class SpaceService
{
    public const ROLES = ['member', 'viewer'];

    /** Fields only the creator of a shared row may change: they point into private data. */
    private const OWNER_ONLY = ['owner', 'shared', 'cid', 'pid', 'after_id'];

    public function __construct(private PDO $pdo)
    {
    }

    /** @return array{space_id: int, role: string}|null */
    public function membership(int $userId): ?array
    {
        $stmt = $this->pdo->prepare('SELECT space_id, role FROM space_members WHERE user_id = ?');
        $stmt->execute([$userId]);
        $row = $stmt->fetch();

        return $row ? ['space_id' => (int)$row['space_id'], 'role' => $row['role']] : null;
    }

    /** @return list<array{id: int, name: string, role: string}> */
    public function members(int $spaceId): array
    {
        $stmt = $this->pdo->prepare('SELECT u.id, COALESCE(NULLIF(u.name, ""), u.username) AS name, m.role
            FROM space_members m JOIN users u ON u.id = m.user_id WHERE m.space_id = ? ORDER BY m.joined_at, u.id');
        $stmt->execute([$spaceId]);

        return array_map(
            fn (array $row): array => ['id' => (int)$row['id'], 'name' => $row['name'], 'role' => $row['role']],
            $stmt->fetchAll()
        );
    }

    public static function roleCanEdit(string $role): bool
    {
        return $role === 'owner' || $role === 'member';
    }

    public static function editableFields(array $payload): array
    {
        return array_diff_key($payload, array_flip(self::OWNER_ONLY));
    }

    /** May $actorId edit shared rows that belong to $ownerId? */
    public function canEdit(int $actorId, int $ownerId): bool
    {
        $actor = $this->membership($actorId);
        $owner = $this->membership($ownerId);

        return $actor !== null && $owner !== null
            && $actor['space_id'] === $owner['space_id']
            && self::roleCanEdit($actor['role']);
    }

    /** Everything the other members shared with this user, or null outside a space. */
    public function familyData(int $userId, EntityRepository $repository): ?array
    {
        $membership = $this->membership($userId);
        if ($membership === null) {
            return null;
        }

        $members = $this->members($membership['space_id']);
        $others = array_values(array_filter(array_column($members, 'id'), fn (int $id): bool => $id !== $userId));

        return ['role' => $membership['role'], 'members' => $members] + $repository->sharedBy($others);
    }

    public function create(int $userId, string $name): void
    {
        $this->pdo->prepare('INSERT INTO spaces (name, invite_code) VALUES (?, ?)')->execute([$name, self::newCode()]);
        $this->addMember((int)$this->pdo->lastInsertId(), $userId, 'owner');
    }

    public function join(int $userId, string $code): bool
    {
        $stmt = $this->pdo->prepare('SELECT id FROM spaces WHERE invite_code = ?');
        $stmt->execute([strtoupper(trim($code))]);
        $spaceId = $stmt->fetchColumn();
        if ($spaceId === false) {
            return false;
        }
        $this->addMember((int)$spaceId, $userId, 'member');

        return true;
    }

    public function details(int $userId): ?array
    {
        $membership = $this->membership($userId);
        if ($membership === null) {
            return null;
        }
        $stmt = $this->pdo->prepare('SELECT name, invite_code FROM spaces WHERE id = ?');
        $stmt->execute([$membership['space_id']]);
        $space = $stmt->fetch();

        return [
            'name' => $space['name'],
            'role' => $membership['role'],
            // Only the owner invites.
            'invite_code' => $membership['role'] === 'owner' ? $space['invite_code'] : null,
            'members' => $this->members($membership['space_id']),
        ];
    }

    public function renewCode(int $spaceId): void
    {
        $this->pdo->prepare('UPDATE spaces SET invite_code = ? WHERE id = ?')->execute([self::newCode(), $spaceId]);
    }

    public function setRole(int $spaceId, int $userId, string $role): void
    {
        $this->pdo->prepare('UPDATE space_members SET role = ? WHERE space_id = ? AND user_id = ? AND role <> "owner"')
            ->execute([$role, $spaceId, $userId]);
    }

    /** Removes a member. When the owner leaves, the whole space is closed. */
    public function leave(int $userId): void
    {
        $membership = $this->membership($userId);
        if ($membership === null) {
            return;
        }

        $leaving = $membership['role'] === 'owner'
            ? array_column($this->members($membership['space_id']), 'id')
            : [$userId];

        foreach ($leaving as $id) {
            // Nothing stays shared, so joining another space later exposes nothing.
            foreach (['projects', 'items'] as $table) {
                $this->pdo->prepare("UPDATE `{$table}` SET shared = 0 WHERE user_id = ? AND shared = 1")->execute([$id]);
            }
        }

        if ($membership['role'] === 'owner') {
            $this->pdo->prepare('DELETE FROM spaces WHERE id = ?')->execute([$membership['space_id']]);
        } else {
            $this->pdo->prepare('DELETE FROM space_members WHERE user_id = ?')->execute([$userId]);
        }
    }

    private function addMember(int $spaceId, int $userId, string $role): void
    {
        $this->pdo->prepare('INSERT INTO space_members (space_id, user_id, role) VALUES (?, ?, ?)')
            ->execute([$spaceId, $userId, $role]);
    }

    private static function newCode(): string
    {
        // No look-alike characters (0/O, 1/I).
        $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        $code = '';
        for ($i = 0; $i < 10; $i++) {
            $code .= $alphabet[random_int(0, strlen($alphabet) - 1)];
        }

        return $code;
    }
}
