<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class Delivery extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = [
        'business_id', 'order_id', 'customer_id', 'goods_category',
        'item_description', 'quantity', 'pickup_location', 'destination',
        'offered_price', 'is_negotiable', 'status', 'transporter_id',
        'counter_price', 'counter_status', 'rejected', 'rejected_reason',
        'rejected_by', 'pickup_latitude', 'pickup_longitude', 'destination_latitude', 'destination_longitude', 'offered_at',
        'accepted_at', 'offer_expires_at', 'auto_dispatched',
        'completion_code', 'completion_code_expires_at', 'completion_code_used_at', 'completion_confirmed_by',
        'parent_delivery_id', 'incident_id', 'leg_number', 'transferred_at',
        'loading_cost', 'loading_cost_verified_by', 'loading_cost_verified_at',
        'loading_cost_disputed', 'loading_cost_dispute_reason',
        'vehicle_type', 'load_size', 'distance_km', 'requested_by', 'rating', 'rating_comment', 'rated_at', 'cancelled_at', 'cancel_reason',
    ];

    /**
     * Transport spec §7: the active Delivery Completion Code belongs to the
     * receiver. It is never serialized by default; receiver-facing endpoints
     * reveal it explicitly through revealCompletionCodeFor().
     */
    protected $hidden = ['completion_code'];

    protected $appends = ['has_active_completion_code'];

    protected function casts(): array
    {
        return [
            'offered_price' => 'decimal:2',
            'is_negotiable' => 'boolean',
            'pickup_latitude' => 'float',
            'pickup_longitude' => 'float',
            'offered_at' => 'datetime',
            'accepted_at' => 'datetime',
            'offer_expires_at' => 'datetime',
            'auto_dispatched' => 'boolean',
            'completion_code_expires_at' => 'datetime',
            'completion_code_used_at' => 'datetime',
            'completion_code' => 'encrypted',
            'transferred_at' => 'datetime',
            'loading_cost' => 'decimal:2',
            'loading_cost_verified_at' => 'datetime',
            'loading_cost_disputed' => 'boolean',
            'leg_number' => 'integer',
            'distance_km' => 'float',
            'rating' => 'integer',
            'rated_at' => 'datetime',
            'cancelled_at' => 'datetime',
        ];
    }

    public function incidents()
    {
        return $this->hasMany(DeliveryIncident::class);
    }

    public function getHasActiveCompletionCodeAttribute(): bool
    {
        return $this->completionCodeIsActive();
    }

    public function completionCodeIsActive(): bool
    {
        return ! empty($this->attributes['completion_code'] ?? null)
            && $this->completion_code_used_at === null
            && $this->completion_code_expires_at !== null
            && $this->completion_code_expires_at->isFuture();
    }

    /** The receiver side of a delivery: the customer account, the shop owner or an admin. */
    public function isReceiver(?User $user): bool
    {
        if (! $user) {
            return false;
        }
        if ($user->role === 'admin') {
            return true;
        }
        if ($user->businesses()->whereKey($this->business_id)->exists()) {
            return true;
        }

        return $this->customerUserId() === (int) $user->id;
    }

    /** Independent of how the customer relation was eager-loaded (column subsets). */
    public function customerUserId(): ?int
    {
        if (! $this->customer_id) {
            return null;
        }
        $id = Customer::whereKey($this->customer_id)->value('user_id');

        return $id !== null ? (int) $id : null;
    }

    public function isAssignedTransporter(?User $user): bool
    {
        return $user && $user->transporter && (int) $this->transporter_id === (int) $user->transporter->id;
    }

    /** Show the active completion code only to the receiver side. */
    public function revealCompletionCodeFor(?User $user): static
    {
        if ($this->completionCodeIsActive() && $this->isReceiver($user)) {
            $this->makeVisible('completion_code');
        }

        return $this;
    }

    public function parentLeg()
    {
        return $this->belongsTo(Delivery::class, 'parent_delivery_id');
    }

    public function nextLegs()
    {
        return $this->hasMany(Delivery::class, 'parent_delivery_id');
    }

    public function feeEvents()
    {
        return $this->hasMany(DeliveryFeeEvent::class);
    }

    public function sourceIncident()
    {
        return $this->belongsTo(DeliveryIncident::class, 'incident_id');
    }

    public function completionConfirmer()
    {
        return $this->belongsTo(User::class, 'completion_confirmed_by');
    }

    public function hasActiveOffer(): bool
    {
        return $this->status === 'pending'
            && ! is_null($this->transporter_id)
            && ($this->offer_expires_at === null || $this->offer_expires_at->isFuture());
    }

    public function business()
    {
        return $this->belongsTo(Business::class);
    }

    public function order()
    {
        return $this->belongsTo(Order::class);
    }

    public function customer()
    {
        return $this->belongsTo(Customer::class);
    }

    public function transporter()
    {
        return $this->belongsTo(Transporter::class);
    }
}
