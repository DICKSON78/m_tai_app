<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Append-only history row for an incident. */
class DeliveryIncidentUpdate extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = ['incident_id', 'user_id', 'action', 'old_values', 'new_values', 'note', 'created_at'];

    protected function casts(): array
    {
        return [
            'old_values' => 'array',
            'new_values' => 'array',
            'created_at' => 'datetime',
        ];
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
