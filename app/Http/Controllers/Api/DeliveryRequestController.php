<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Business;
use App\Models\Delivery;
use App\Models\DeliveryRate;
use App\Models\Order;
use App\Models\UserNotification;
use App\Services\DeliveryDispatchService;
use App\Services\DeliveryFareService;
use App\Services\DeliveryRequestService;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Illuminate\Support\Facades\Log;

/**
 * Uber-style delivery: price quotes, a shop requesting a driver for an order,
 * cancelling while the driver has not picked up yet, and rating the driver.
 */
class DeliveryRequestController extends Controller
{
    public function __construct(
        private DeliveryFareService $fares,
        private DeliveryRequestService $requests,
        private DeliveryDispatchService $dispatch,
    ) {
    }

    /** Fares for every vehicle type, from a shop (or a pinned pickup) to a pinned drop-off. */
    public function quote(Request $request)
    {
        $v = $request->validate([
            'business_id' => 'nullable|integer|exists:businesses,id',
            'pickup_latitude' => 'nullable|required_without:business_id|numeric|between:-90,90',
            'pickup_longitude' => 'nullable|required_without:business_id|numeric|between:-180,180',
            'destination_latitude' => 'required|numeric|between:-90,90',
            'destination_longitude' => 'required|numeric|between:-180,180',
            'load_size' => 'nullable|in:'.implode(',', DeliveryFareService::loadSizeKeys()),
        ]);

        $pickup = isset($v['pickup_latitude'], $v['pickup_longitude'])
            ? ['lat' => (float) $v['pickup_latitude'], 'lng' => (float) $v['pickup_longitude']]
            : $this->fares->businessPoint(Business::findOrFail($v['business_id']));

        if (! $pickup) {
            return response()->json([
                'message' => __('This shop has not set its location yet, so the delivery price cannot be worked out.'),
                'options' => [],
            ], 422);
        }

        return response()->json($this->fares->quote($pickup, [
            'lat' => (float) $v['destination_latitude'], 'lng' => (float) $v['destination_longitude'],
        ], $v['load_size'] ?? null) + ['pickup' => $pickup]);
    }

    public function rates()
    {
        return response()->json(['data' => $this->fares->rates()]);
    }

    /** Shop (owner or staff): request a driver for an order. */
    public function requestForOrder(Request $request, Order $order)
    {
        $user = $request->user();
        $allowed = $user->businesses()->pluck('id')->merge($user->employees()->pluck('business_id'));
        if (! $allowed->contains($order->business_id)) {
            abort(403);
        }

        if (in_array($order->status, ['cancelled', 'completed'], true)) {
            return response()->json(['message' => __('This order is closed.')], 422);
        }

        $v = $request->validate([
            'vehicle_type' => 'required|string|exists:delivery_rates,vehicle_type',
            'load_size' => 'nullable|in:'.implode(',', DeliveryFareService::loadSizeKeys()),
            'pickup_latitude' => 'nullable|numeric|between:-90,90',
            'pickup_longitude' => 'nullable|numeric|between:-180,180',
            'destination' => 'nullable|string|max:500',
            'destination_latitude' => 'nullable|numeric|between:-90,90',
            'destination_longitude' => 'nullable|numeric|between:-180,180',
        ]);

        // Older app versions don't send a load size; newer ones always do.
        if (! DeliveryFareService::fits($v['vehicle_type'], $v['load_size'] ?? null)) {
            throw ValidationException::withMessages(['vehicle_type' => [$this->fares->tooSmallMessage($v['vehicle_type'], $v['load_size'])]]);
        }

        $pickup = isset($v['pickup_latitude'], $v['pickup_longitude'])
            ? ['lat' => (float) $v['pickup_latitude'], 'lng' => (float) $v['pickup_longitude']] : null;
        $destination = isset($v['destination_latitude'], $v['destination_longitude'])
            ? array_filter(['lat' => (float) $v['destination_latitude'], 'lng' => (float) $v['destination_longitude'], 'label' => $v['destination'] ?? null])
            : null;

        if ($destination) {
            $order->forceFill([
                'delivery_latitude' => $destination['lat'],
                'delivery_longitude' => $destination['lng'],
                'delivery_address' => $order->delivery_address ?: ($destination['label'] ?? null),
            ])->save();
        }

        if (! empty($v['load_size'])) {
            $order->forceFill(['delivery_load_size' => $v['load_size']])->save();
        }
        $delivery = $this->requests->forOrder($order, $user, $v['vehicle_type'], $pickup, $destination);

        return response()->json([
            'message' => $delivery->transporter_id
                ? __('Request sent to the nearest driver. Waiting for them to accept.')
                : __('No driver of this type is online nearby yet. We keep looking and send it to the first one.'),
            'delivery' => $delivery->load('transporter:id,full_name,phone,vehicle_type,plate_number,ratings'),
        ], 201);
    }

    /** The order's current delivery (for order screens). */
    public function forOrder(Request $request, Order $order)
    {
        $user = $request->user();
        $isShop = $user->businesses()->whereKey($order->business_id)->exists()
            || $user->employees()->where('business_id', $order->business_id)->exists();
        $isCustomer = $order->customer && (int) $order->customer->user_id === (int) $user->id;
        if (! $isShop && ! $isCustomer && $user->role !== 'admin') {
            abort(403);
        }

        $delivery = $this->requests->activeFor($order);

        return response()->json([
            'delivery' => $delivery?->load('transporter:id,full_name,phone,vehicle_type,plate_number,ratings'),
            'order' => $order->only(['id', 'delivery_requested', 'delivery_vehicle_type', 'delivery_load_size', 'delivery_fee', 'delivery_distance_km', 'delivery_latitude', 'delivery_longitude', 'delivery_address', 'status']),
        ]);
    }

    /** The receiver side stops the request before the goods are picked up. */
    public function cancel(Request $request, Delivery $delivery)
    {
        if (! $delivery->isReceiver($request->user())) {
            abort(403);
        }
        if (! in_array($delivery->status, ['pending', 'accepted'], true)) {
            return response()->json(['message' => __('The driver already has the goods; this delivery can no longer be cancelled.')], 422);
        }

        $v = $request->validate(['reason' => 'nullable|string|max:255']);
        $driver = $delivery->transporter;

        $delivery->update([
            'status' => 'cancelled',
            'cancelled_at' => now(),
            'cancel_reason' => $v['reason'] ?? null,
            'offer_expires_at' => null,
        ]);

        if ($driver?->user) {
            $title = __('Delivery cancelled');
            $body = __('The request :from → :to was cancelled.', ['from' => $delivery->pickup_location, 'to' => $delivery->destination]);
            try {
                PushNotificationController::sendNotification($driver->user, $title, $body, ['type' => 'delivery_update', 'delivery_id' => $delivery->id]);
            } catch (\Throwable $e) {
                Log::info('Cancel push failed', ['delivery' => $delivery->id]);
            }
            UserNotification::create(['user_id' => $driver->user_id, 'title' => $title, 'message' => $body, 'type' => 'delivery_update']);
        }

        return response()->json(['message' => __('Delivery cancelled.'), 'delivery' => $delivery->fresh()]);
    }

    /** Rate the driver once the goods arrived (1–5 stars, optional comment). */
    public function rate(Request $request, Delivery $delivery)
    {
        if (! $delivery->isReceiver($request->user())) {
            abort(403);
        }
        if ($delivery->status !== 'delivered' || ! $delivery->transporter_id) {
            return response()->json(['message' => __('You can rate the driver after the delivery is complete.')], 422);
        }
        if ($delivery->rated_at) {
            return response()->json(['message' => __('This delivery has already been rated.')], 422);
        }

        $v = $request->validate([
            'rating' => 'required|integer|between:1,5',
            'comment' => 'nullable|string|max:500',
        ]);

        $delivery->update(['rating' => $v['rating'], 'rating_comment' => $v['comment'] ?? null, 'rated_at' => now()]);
        $this->fares->refreshDriverRating($delivery->transporter);

        return response()->json(['message' => __('Thank you for rating the driver.'), 'delivery' => $delivery->fresh()]);
    }

    // ---- Admin: fares ----

    public function adminRates()
    {
        return response()->json(['data' => DeliveryRate::orderBy('sort')->orderBy('id')->get()]);
    }

    public function adminUpdateRate(Request $request, DeliveryRate $rate)
    {
        $v = $request->validate([
            'label' => 'sometimes|string|max:60',
            'base_fare' => 'sometimes|numeric|min:0|max:10000000',
            'per_km' => 'sometimes|numeric|min:0|max:1000000',
            'is_active' => 'sometimes|boolean',
        ]);
        $rate->update($v);

        return response()->json(['message' => __('Saved.'), 'data' => $rate->fresh()]);
    }
}
