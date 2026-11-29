<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class CheckoutRequest extends Model
{
    use HasFactory;

    protected $fillable = [
        'idempotency_key',
        'fingerprint',
        'user_id',
        'status',
        'used_explicit_key',
        'response_status',
        'response_body',
    ];

    protected function casts(): array
    {
        return [
            'used_explicit_key' => 'boolean',
            'response_body' => 'array',
        ];
    }
}
