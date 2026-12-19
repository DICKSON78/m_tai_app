<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Create Order §9: store-issued, user-bound, revocable read-only availability access. */
class TrustedStockAccess extends Model
{
    protected $table = 'trusted_stock_access';

    protected $fillable = ['business_id', 'user_id', 'created_by', 'code_hash', 'label', 'expires_at', 'revoked_at', 'last_used_at'];

    protected $hidden = ['code_hash'];

    protected function casts(): array
    {
        return [
            'expires_at' => 'datetime',
            'revoked_at' => 'datetime',
            'last_used_at' => 'datetime',
        ];
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function business()
    {
        return $this->belongsTo(Business::class);
    }

    public function isActive(): bool
    {
        return ! $this->revoked_at && (! $this->expires_at || $this->expires_at->isFuture());
    }
}
