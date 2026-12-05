<?php
declare(strict_types=1);

namespace App\Services;

use App\Core\{Database, HttpException, Lang};
use App\Repositories\{EntityRepository, SpaceRepository};

/** Family space: one owner invites members (edit shared rows) and viewers (read only). */
final class SpaceService
{
    public const ROLES = ['member', 'viewer'];
    /** Fields only the creator of a shared row may change: they point into private data. */
    private const OWNER_ONLY = ['owner', 'shared', 'cid', 'pid', 'after_id'];

    public function __construct(private readonly SpaceRepository $spaces = new SpaceRepository())
    {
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
        $actor = $this->spaces->membership($actorId);
        $owner = $this->spaces->membership($ownerId);
        return $actor !== null && $owner !== null && $actor['space_id'] === $owner['space_id'] && self::roleCanEdit($actor['role']);
    }

    /** Everything the other members shared with this user, or null outside a space. */
    public function familyData(int $userId): ?array
    {
        $membership = $this->spaces->membership($userId);
        if ($membership === null) {
            return null;
        }
        $members = $this->spaces->members($membership['space_id']);
        $others = array_values(array_filter(array_column($members, 'id'), fn (int $id): bool => $id !== $userId));
        return ['role' => $membership['role'], 'members' => $members] + EntityRepository::sharedBy($others);
    }

    public function details(int $userId): ?array
    {
        $membership = $this->spaces->membership($userId);
        $space = $membership ? $this->spaces->space($membership['space_id']) : null;
        if ($space === null) {
            return null;
        }
        return [
            'name' => $space['name'],
            'role' => $membership['role'],
            'invite_code' => $membership['role'] === 'owner' ? $space['invite_code'] : null,   // only the owner invites
            'members' => $this->spaces->members($membership['space_id']),
        ];
    }

    /** POST /api/space {action: create|join|leave|new_code|set_role|remove}. Returns the new state. */
    public function act(int $userId, array $input, string $ip): ?array
    {
        $action = (string) ($input['action'] ?? '');
        Database::transaction(function () use ($userId, $input, $action, $ip): void {
            $membership = $this->spaces->membership($userId);
            switch ($action) {
                case 'create':
                case 'join':
                    if ($membership !== null) {
                        throw new HttpException('conflict', 409, Lang::t('space.already_member'));
                    }
                    if ($action === 'create') {
                        $id = $this->spaces->create(self::text($input['name'] ?? null, 'name', 100), self::newCode());
                        $this->spaces->addMember($id, $userId, 'owner');
                        break;
                    }
                    AuthService::limit('space-join', $ip, 10, 300);
                    $spaceId = $this->spaces->findByCode(strtoupper(self::text($input['code'] ?? null, 'code', 16)));
                    if ($spaceId === null) {
                        throw new HttpException('not_found', 404, Lang::t('space.invite_invalid'));
                    }
                    $this->spaces->addMember($spaceId, $userId, 'member');
                    break;
                case 'leave':
                    $this->leave($userId);
                    break;
                case 'new_code':
                    $this->spaces->setCode(self::ownedSpace($membership), self::newCode());
                    break;
                case 'set_role':
                case 'remove':
                    $spaceId = self::ownedSpace($membership);
                    $targetId = (int) ($input['user_id'] ?? 0);
                    $target = $this->spaces->membership($targetId);
                    if ($targetId === $userId || $target === null || $target['space_id'] !== $spaceId) {
                        throw new HttpException('not_found', 404, Lang::t('space.member_not_found'));
                    }
                    if ($action === 'remove') {
                        $this->leave($targetId);
                    } elseif (in_array($input['role'] ?? '', self::ROLES, true)) {
                        $this->spaces->setRole($spaceId, $targetId, (string) $input['role']);
                    } else {
                        throw new HttpException('invalid_input', 400, Lang::t('space.role_unknown'));
                    }
                    break;
                default:
                    throw new HttpException('invalid_input', 400, Lang::t('common.unknown_action'));
            }
        });
        return $this->details($userId);
    }

    /** Removes a member. When the owner leaves, the whole space is closed. Nothing stays shared. */
    private function leave(int $userId): void
    {
        $membership = $this->spaces->membership($userId);
        if ($membership === null) {
            return;
        }
        $owner = $membership['role'] === 'owner';
        EntityRepository::unshareAll($owner ? array_column($this->spaces->members($membership['space_id']), 'id') : [$userId]);
        $owner ? $this->spaces->delete($membership['space_id']) : $this->spaces->removeMember($userId);
    }

    private static function ownedSpace(?array $membership): int
    {
        if ($membership === null || $membership['role'] !== 'owner') {
            throw new HttpException('forbidden', 403, Lang::t('space.owner_only'));
        }
        return $membership['space_id'];
    }

    private static function text(mixed $value, string $field, int $max): string
    {
        $value = is_string($value) ? trim($value) : '';
        if ($value === '' || mb_strlen($value) > $max) {
            throw new HttpException('invalid_input', 400, Lang::t('request.field_invalid', ['field' => $field]));
        }
        return $value;
    }

    /** No look-alike characters (0/O, 1/I). */
    private static function newCode(): string
    {
        $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        $code = '';
        for ($i = 0; $i < 10; $i++) {
            $code .= $alphabet[random_int(0, strlen($alphabet) - 1)];
        }
        return $code;
    }
}
