<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class DeliveryIncident extends Model
{
    use HasFactory;

    protected $fillable = [
        'delivery_id', 'reported_by', 'reporter_role', 'incident_type', 'status',
        'vehicle_condition_percent', 'cargo_condition_percent', 'description', 'location',
        'police_reference', 'insurer_reference', 'evidence_photos',
        'resolution_notes', 'reviewed_by', 'reviewed_at',
    ];

    protected function casts(): array
    {
        return [
            'evidence_photos' => 'array',
            'reviewed_at' => 'datetime',
            'vehicle_condition_percent' => 'integer',
            'cargo_condition_percent' => 'integer',
        ];
    }

    public function delivery()
    {
        return $this->belongsTo(Delivery::class);
    }

    public function reporter()
    {
        return $this->belongsTo(User::class, 'reported_by');
    }

    public function reviewer()
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }
}
