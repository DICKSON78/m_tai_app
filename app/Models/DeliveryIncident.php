<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class DeliveryIncident extends Model
{
    use HasFactory;

    /** Transport spec §3 */
    public const TYPES = ['accident', 'breakdown', 'theft', 'other'];

    public const CARGO_STATUSES = ['safe', 'damaged', 'missing', 'unknown'];

    public const VEHICLE_CONDITIONS = [25, 50, 75, 100];

    public const CARGO_DAMAGE = [0, 25, 50, 75, 100];

    /** Transport spec §4 (proposed labels, D-11 defaults) */
    public const STATUSES = [
        'submitted', 'under_review', 'more_info_required', 'approved_for_shifting',
        'not_approved', 'in_progress', 'resolved', 'disputed',
    ];

    /** Statuses an authorised reviewer may set directly. */
    public const REVIEW_STATUSES = [
        'under_review', 'more_info_required', 'approved_for_shifting', 'not_approved', 'resolved',
    ];

    public const RESPONSIBLE_PARTIES = ['first_transporter', 'second_transporter', 'customer', 'shop', 'none', 'undetermined'];

    protected $fillable = [
        'reference_no', 'delivery_id', 'reported_by', 'reporter_role', 'incident_type', 'status',
        'vehicle_condition_percent', 'cargo_condition_percent', 'cargo_status', 'vehicle_identifier',
        'description', 'location', 'latitude', 'longitude',
        'police_reference', 'insurer_reference', 'evidence_photos',
        'resolution_notes', 'reviewed_by', 'reviewed_at', 'responsible_party', 'responsibility_reason',
    ];

    protected function casts(): array
    {
        return [
            'evidence_photos' => 'array',
            'reviewed_at' => 'datetime',
            'vehicle_condition_percent' => 'integer',
            'cargo_condition_percent' => 'integer',
            'latitude' => 'float',
            'longitude' => 'float',
        ];
    }

    protected static function booted(): void
    {
        static::created(function (DeliveryIncident $incident) {
            if (! $incident->reference_no) {
                $incident->reference_no = 'INC-'.str_pad((string) $incident->id, 6, '0', STR_PAD_LEFT);
                $incident->saveQuietly();
            }
        });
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

    public function updates()
    {
        return $this->hasMany(DeliveryIncidentUpdate::class, 'incident_id')->orderBy('id');
    }

    public function evidence()
    {
        return $this->hasMany(DeliveryIncidentEvidence::class, 'incident_id');
    }

    public function feeEvents()
    {
        return $this->hasMany(DeliveryFeeEvent::class, 'incident_id')->orderBy('id');
    }

    public function shiftedLegs()
    {
        return $this->hasMany(Delivery::class, 'incident_id');
    }

    /** Append-only audit entry (Transport spec §9: never overwrite earlier records). */
    public function logUpdate(?User $user, string $action, array $old = [], array $new = [], ?string $note = null): DeliveryIncidentUpdate
    {
        return $this->updates()->create([
            'user_id' => $user?->id,
            'action' => $action,
            'old_values' => $old ?: null,
            'new_values' => $new ?: null,
            'note' => $note,
            'created_at' => now(),
        ]);
    }
}
