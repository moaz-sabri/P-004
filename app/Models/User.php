<?php
declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** An account. The password hash never leaves the Repository. */
final class User extends Model
{
    public const UPDATED_AT = null;
    protected $table = 'users';
    protected $guarded = ['id'];
    protected $hidden = ['password_hash'];
    protected $casts = ['id' => 'integer'];
}
