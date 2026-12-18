<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Storage;

class DeliveryIncidentEvidence extends Model
{
    protected $table = 'delivery_incident_evidence';

    public $timestamps = false;

    protected $fillable = ['incident_id', 'uploaded_by', 'path', 'original_name', 'mime_type', 'uploaded_at'];

    protected $appends = ['url'];

    protected function casts(): array
    {
        return ['uploaded_at' => 'datetime'];
    }

    public function getUrlAttribute(): string
    {
        return Storage::disk('public')->url($this->path);
    }

    public function uploader()
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }
}
