<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Append-only financial history for a delivery leg (Transport spec §6):
 * reported, assessed, approved and rejected fees, deductions and payment
 * adjustments are separate rows; the original reported amount is never
 * overwritten and nothing here charges anyone automatically.
 */
class DeliveryFeeEvent extends Model
{
    public const UPDATED_AT = null;

    public const TYPES = [
        'shifting_fee_reported', 'shifting_fee_assessed', 'shifting_fee_approved', 'shifting_fee_rejected',
        'deduction_approved', 'payment_adjustment', 'disputed',
        'loading_cost_verified', 'loading_cost_disputed',
    ];

    protected $fillable = [
        'delivery_id', 'incident_id', 'type', 'amount', 'actor_id', 'responsible_party', 'reason', 'meta', 'created_at',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'meta' => 'array',
            'created_at' => 'datetime',
        ];
    }

    public function actor()
    {
        return $this->belongsTo(User::class, 'actor_id');
    }

    public function delivery()
    {
        return $this->belongsTo(Delivery::class);
    }
}
