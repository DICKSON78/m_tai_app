<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Du4meRequest extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id', 'business_id', 'assigned_to', 'title', 'description',
        'attachment_path', 'status', 'recorded_reference', 'receiver_confirmed_at', 'notes',
    ];

    protected function casts(): array
    {
        return [
            'receiver_confirmed_at' => 'datetime',
        ];
    }

    public function user() { return $this->belongsTo(User::class); }
    public function business() { return $this->belongsTo(Business::class); }
    public function assignee() { return $this->belongsTo(User::class, 'assigned_to'); }
}
