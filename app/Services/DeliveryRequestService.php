<?php

namespace App\Services;

use App\Http\Controllers\Api\PushNotificationController;
use App\Models\Delivery;
use App\Models\Order;
use App\Models\User;
use App\Models\UserNotification;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

/**
 * Turns an order into a delivery request and starts looking for the nearest driver
 * of the chosen vehicle type, like requesting a ride.
 */
class DeliveryRequestService
{
    public function __construct(
        private DeliveryFareService $fares,
        private DeliveryDispatchService $dispatch,
    ) {
    }

    /** The order's delivery that is still going (not cancelled), if any. */
    public function activeFor(Order $order): ?Delivery
    {
        return $order->deliveries()->where('status', '!=', 'cancelled')->latest('id')->first();
    }

    /**
     * @param  array{lat: float, lng: float}|null  $pickup  Overrides the shop's saved point.
     * @param  array{lat: float, lng: float, label?: string}|null  $destination  Overrides the order's pin.
     */
    public function forOrder(Order $order, ?User $requester, string $vehicleType, ?array $pickup = null, ?array $destination = null): Delivery
    {
        if ($existing = $this->activeFor($order)) {
            return $existing;
        }

        $rate = $this->fares->rateFor($vehicleType);
        if (! $rate) {
            throw ValidationException::withMessages(['vehicle_type' => [__('Choose a vehicle type.')]]);
        }

        $business = $order->business;
        if ($pickup && $business && $business->latitude === null) {
            // First pin from the shop's own device becomes its pickup point.
            $business->forceFill(['latitude' => $pickup['lat'], 'longitude' => $pickup['lng']])->save();
        }
        $pickup ??= $business ? $this->fares->businessPoint($business) : null;

        $destination ??= ($order->delivery_latitude !== null && $order->delivery_longitude !== null)
            ? ['lat' => (float) $order->delivery_latitude, 'lng' => (float) $order->delivery_longitude]
            : null;

        if (! $destination) {
            throw ValidationException::withMessages(['destination' => [__('Pin where the goods should go first.')]]);
        }

        $km = $pickup ? $this->fares->roadKm($pickup['lat'], $pickup['lng'], $destination['lat'], $destination['lng']) : null;
        $fare = $this->fares->fare($rate, $km ?? 0);

        $items = $order->items()->with('product:id,name')->get();
        $description = $items->map(fn ($i) => trim(($i->product->name ?? __('Item')).' × '.(float) $i->quantity))->take(5)->implode(', ');

        $delivery = $order->deliveries()->create([
            'business_id' => $order->business_id,
            'customer_id' => $order->customer_id,
            'goods_category' => 'listed', // goods from the shop's own catalogue (column is an enum in MySQL)
            'item_description' => $description !== '' ? mb_substr($description, 0, 1000) : __('Order :code', ['code' => $order->transaction_code]),
            'quantity' => max(1, (int) round($items->sum('quantity'))),
            'pickup_location' => $business ? ($business->business_name.' — '.$this->fares->businessAddress($business)) : '-',
            'destination' => $destination['label'] ?? ($order->delivery_address ?: __('Customer location')),
            'offered_price' => $fare,
            'is_negotiable' => false,
            'vehicle_type' => $rate->vehicle_type,
            'load_size' => $order->delivery_load_size,
            'distance_km' => $km,
            'requested_by' => $requester?->id,
            'pickup_latitude' => $pickup['lat'] ?? null,
            'pickup_longitude' => $pickup['lng'] ?? null,
            'destination_latitude' => $destination['lat'],
            'destination_longitude' => $destination['lng'],
            'status' => 'pending',
        ]);

        $order->forceFill([
            'delivery_requested' => true,
            'delivery_vehicle_type' => $rate->vehicle_type,
            'delivery_fee' => $fare,
            'delivery_distance_km' => $km,
        ])->save();

        $this->dispatch->offer($delivery);
        $this->tellCustomer($order, $delivery, __('Finding a driver'), __('We are looking for the nearest :vehicle for order :code.', [
            'vehicle' => $rate->label, 'code' => $order->transaction_code,
        ]));

        return $delivery->fresh();
    }

    public function tellCustomer(Order $order, Delivery $delivery, string $title, string $body): void
    {
        $user = $order->customer?->user;
        if (! $user) {
            return;
        }

        $link = "/(customer)/delivery-detail?id={$delivery->id}";
        try {
            PushNotificationController::sendNotification($user, $title, $body, [
                'type' => 'delivery_update', 'delivery_id' => $delivery->id, 'link' => $link,
            ]);
        } catch (\Throwable $e) {
            Log::info('Delivery push to customer failed', ['delivery' => $delivery->id, 'error' => $e->getMessage()]);
        }

        UserNotification::create([
            'user_id' => $user->id, 'title' => $title, 'message' => $body, 'type' => 'delivery_update', 'link' => $link,
        ]);
    }
}
