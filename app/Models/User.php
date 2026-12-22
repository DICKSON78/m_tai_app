<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable;

    protected $fillable = [
        'name', 'email', 'password', 'phone', 'photo', 'role',
        'location', 'street', 'road', 'age', 'user_code',
        'nida_number', 'region', 'district', 'ward', 'is_active', 'is_verified', 'current_business_id',
        'google_id', 'avatar', 'locale',
    ];

    protected $hidden = ['password', 'remember_token', 'roles'];

    protected $appends = ['available_roles'];

    /** Roles one person can hold together on a single account (switching between them). */
    public const JOINABLE_ROLES = ['customer', 'business_owner', 'transporter'];

    /** Every role this account holds; `role` is the one in use now. */
    public function grantedRoles(): array
    {
        return array_values(array_unique(array_filter(array_merge($this->roles ?? [], [$this->role]))));
    }

    protected function availableRoles(): Attribute
    {
        return Attribute::make(get: fn () => $this->grantedRoles());
    }

    public function holdsRole(string $role): bool
    {
        return in_array($role, $this->grantedRoles(), true);
    }

    /** Add a role to the account and make it the active one. */
    public function grantRole(string $role): void
    {
        $this->forceFill([
            'roles' => array_values(array_unique(array_merge($this->grantedRoles(), [$role]))),
            'role' => $role,
        ])->save();
    }

    /** Avatar as a full URL: Google profile pictures are already absolute, uploads are stored as paths. */
    protected function avatar(): Attribute
    {
        return Attribute::make(get: function ($value) {
            if (! $value) {
                return null;
            }

            return preg_match('#^https?://#i', $value)
                ? $value
                : url(\Illuminate\Support\Facades\Storage::disk('public')->url($value));
        });
    }

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_active' => 'boolean',
            'is_verified' => 'boolean',
            'current_business_id' => 'integer',
            'roles' => 'array',
        ];
    }

    public function businesses()
    {
        return $this->hasMany(Business::class, 'user_id');
    }

    public function employees()
    {
        return $this->hasMany(Employee::class, 'user_id');
    }

    public function customer()
    {
        return $this->hasOne(Customer::class);
    }

    public function transporter()
    {
        return $this->hasOne(Transporter::class);
    }

    public function userNotifications()
    {
        return $this->hasMany(UserNotification::class);
    }

    public function wishlist()
    {
        return $this->hasMany(Wishlist::class);
    }

    public function reviews()
    {
        return $this->hasMany(Review::class);
    }

    public function notifications()
    {
        return $this->hasMany(UserNotification::class);
    }

    public function isAdmin()
    {
        return $this->role === 'admin';
    }

    public function isBusinessOwner()
    {
        return $this->role === 'business_owner';
    }

    public function isEmployee()
    {
        return $this->role === 'employee';
    }

    public function isCustomer()
    {
        return $this->role === 'customer';
    }

    public function isTransporter()
    {
        return $this->role === 'transporter';
    }

    public static function generateUserCode(): string
    {
        $prefix = 'CTVK-';
        for ($attempt = 0; $attempt < 5; $attempt++) {
            $last = static::where('user_code', 'like', $prefix . '%')->orderByDesc('user_code')->first();
            $number = $last ? intval(substr($last->user_code, strlen($prefix))) + 1 : 1;
            $code = $prefix . str_pad($number, 6, '0', STR_PAD_LEFT);
            if (! static::where('user_code', $code)->exists()) {
                return $code;
            }
        }

        return $prefix . str_pad((static::max('id') ?? 0) + 1, 6, '0', STR_PAD_LEFT);
    }
}
