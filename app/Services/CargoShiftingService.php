<?php

namespace App\Services;

use App\Models\Delivery;
use App\Models\DeliveryIncident;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

/**
 * Transport spec §5 / D-12: cargo shifting only happens after an authorised
 * reviewer has approved it for a specific incident. The first leg is closed as
 * `transferred` (never as delivered), a linked second leg is created as a
 * normal job, and the original history is preserved.
 */
class CargoShiftingService
{
    public function __construct(private DeliveryDispatchService $dispatch) {}

    /**
     * @param  array{pickup_location?: string|null, offered_price?: float|int|string|null, note?: string|null}  $payload
     */
    public function createNextLeg(DeliveryIncident $incident, User $reviewer, array $payload = []): Delivery
    {
        if ($incident->status !== 'approved_for_shifting') {
            throw ValidationException::withMessages([
                'incident' => 'Cargo shifting must be approved for this incident before a new leg is created.',
            ]);
        }

        $first = $incident->delivery;
        if (! $first || ! in_array($first->status, ['accepted', 'in_transit'], true)) {
            throw ValidationException::withMessages([
                'delivery' => 'Only an active leg (accepted or in transit) can be transferred.',
            ]);
        }

        $pickup = trim((string) ($payload['pickup_location'] ?? '')) ?: ($incident->location ?: $first->pickup_location);

        $next = DB::transaction(function () use ($incident, $reviewer, $first, $payload, $pickup) {
            $old = ['status' => $first->status];

            // The first leg is transferred / not completed; its code can no longer complete anything.
            $first->update([
                'status' => 'transferred',
                'transferred_at' => now(),
                'completion_code' => null,
                'completion_code_expires_at' => null,
            ]);

            $next = Delivery::create([
                'business_id' => $first->business_id,
                'order_id' => $first->order_id,
                'customer_id' => $first->customer_id,
                'parent_delivery_id' => $first->id,
                'incident_id' => $incident->id,
                'leg_number' => ((int) $first->leg_number ?: 1) + 1,
                'goods_category' => $first->goods_category,
                'item_description' => $first->item_description,
                'quantity' => $first->quantity,
                'pickup_location' => $pickup,
                'destination' => $first->destination,
                'offered_price' => $payload['offered_price'] ?? $first->offered_price,
                'is_negotiable' => $first->is_negotiable,
                'pickup_latitude' => $incident->latitude ?? $first->pickup_latitude,
                'pickup_longitude' => $incident->longitude ?? $first->pickup_longitude,
                'destination_latitude' => $first->destination_latitude,
                'destination_longitude' => $first->destination_longitude,
                'status' => 'pending',
            ]);

            $incident->update(['status' => 'in_progress']);

            $incident->logUpdate($reviewer, 'leg_created', $old + ['incident_status' => 'approved_for_shifting'], [
                'first_leg_status' => 'transferred',
                'new_leg_id' => $next->id,
                'leg_number' => $next->leg_number,
                'incident_status' => 'in_progress',
            ], $payload['note'] ?? null);

            return $next;
        });

        try {
            $this->dispatch->offer($next->fresh(), $first->transporter_id ? [$first->transporter_id] : []);
        } catch (\Throwable $e) {
            Log::warning('Second-leg dispatch failed', ['delivery' => $next->id, 'error' => $e->getMessage()]);
        }

        return $next->fresh();
    }

    /** Walk to the first leg and return every leg of the chain in order. */
    public function chainFor(Delivery $delivery): \Illuminate\Support\Collection
    {
        $root = $delivery;
        $guard = 0;
        while ($root->parent_delivery_id && $guard++ < 20) {
            $parent = Delivery::withTrashed()->find($root->parent_delivery_id);
            if (! $parent) {
                break;
            }
            $root = $parent;
        }

        $legs = collect([$root]);
        $frontier = [$root->id];
        $guard = 0;
        while ($frontier && $guard++ < 20) {
            $children = Delivery::whereIn('parent_delivery_id', $frontier)->orderBy('leg_number')->get();
            $legs = $legs->concat($children);
            $frontier = $children->pluck('id')->all();
        }

        return $legs->values();
    }
}
