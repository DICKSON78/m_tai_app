<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\Customer;
use App\Models\Delivery;
use App\Models\Order;
use App\Models\Product;
use App\Models\Transporter;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** Delivery like Uber: fare by distance and vehicle, auto request on confirm, cancel, rate. */
class UberDeliveryTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;
    private User $buyer;
    private Business $shop;
    private Customer $customer;

    protected function setUp(): void
    {
        parent::setUp();
        Http::fake(); // never call OpenStreetMap from tests

        $this->owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $this->shop = Business::factory()->create([
            'user_id' => $this->owner->id, 'latitude' => -6.8160, 'longitude' => 39.2803, // Kariakoo
        ]);
        $this->buyer = User::factory()->create(['role' => 'customer', 'is_active' => true]);
        $this->customer = Customer::create([
            'business_id' => $this->shop->id, 'user_id' => $this->buyer->id,
            'full_name' => 'Buyer', 'phone' => '0712000999', 'customer_code' => 'CTM-UB0001',
        ]);
    }

    private function driver(string $vehicle, float $lat = -6.8170, float $lng = 39.2810): Transporter
    {
        $u = User::factory()->create(['role' => 'transporter', 'is_active' => true]);

        return Transporter::create([
            'user_id' => $u->id, 'full_name' => 'Driver '.$vehicle, 'phone' => '0755'.rand(100000, 999999),
            'vehicle_type' => $vehicle, 'is_active' => true, 'is_online' => true, 'latitude' => $lat, 'longitude' => $lng,
        ]);
    }

    private function order(array $extra = []): Order
    {
        return Order::create(array_merge([
            'business_id' => $this->shop->id, 'customer_id' => $this->customer->id,
            'transaction_code' => 'TX'.rand(10000, 99999), 'subtotal' => 10000, 'discount' => 0, 'tax' => 0, 'total' => 10000,
            'status' => 'pending', 'payment_status' => 'unpaid', 'stock_status' => 'pending',
            'delivery_address' => 'Mikocheni B', 'delivery_requested' => true, 'delivery_vehicle_type' => 'motorcycle',
            'delivery_latitude' => -6.7700, 'delivery_longitude' => 39.2400, // ~7 km away
        ], $extra));
    }

    public function test_quote_prices_every_vehicle_from_the_shop_and_counts_nearby_drivers(): void
    {
        $this->driver('motorcycle');
        Sanctum::actingAs($this->buyer);

        $res = $this->postJson('/api/deliveries/quote', [
            'business_id' => $this->shop->id, 'destination_latitude' => -6.7700, 'destination_longitude' => 39.2400,
        ])->assertOk();

        $km = $res->json('distance_km');
        $this->assertGreaterThan(5, $km);
        $boda = collect($res->json('options'))->firstWhere('vehicle_type', 'motorcycle');
        $this->assertEquals(ceil((1000 + 500 * $km) / 100) * 100, $boda['fare']);
        $this->assertSame(1, $boda['drivers_nearby']);
        $this->assertNotNull($boda['pickup_eta_minutes']);
        $lori = collect($res->json('options'))->firstWhere('vehicle_type', 'truck');
        $this->assertGreaterThan($boda['fare'], $lori['fare']);
        $this->assertSame(0, $lori['drivers_nearby']);
    }

    public function test_confirming_a_delivery_order_calls_the_nearest_driver_of_that_vehicle(): void
    {
        $car = $this->driver('car', -6.8161, 39.2804);       // closest, but wrong vehicle
        $boda = $this->driver('motorcycle', -6.8200, 39.2850);
        $order = $this->order();

        Sanctum::actingAs($this->owner);
        $this->postJson("/api/owner/orders/{$order->id}/status", ['status' => 'confirmed'])->assertOk();

        $delivery = Delivery::where('order_id', $order->id)->firstOrFail();
        $this->assertSame($boda->id, $delivery->transporter_id);
        $this->assertNotSame($car->id, $delivery->transporter_id);
        $this->assertSame('motorcycle', $delivery->vehicle_type);
        $this->assertSame($this->buyer->id, $delivery->requested_by);
        $this->assertGreaterThan(1000, (float) $delivery->offered_price);
        $this->assertFalse((bool) $delivery->is_negotiable);
        $this->assertEquals((float) $delivery->offered_price, (float) $order->fresh()->delivery_fee);

        // Confirming twice does not create a second delivery.
        $this->postJson("/api/owner/orders/{$order->id}/status", ['status' => 'confirmed']);
        $this->assertSame(1, Delivery::where('order_id', $order->id)->count());
    }

    public function test_shop_requests_a_driver_for_an_order_without_a_pin_by_giving_one(): void
    {
        $this->driver('tuktuk');
        $order = $this->order(['delivery_requested' => false, 'delivery_vehicle_type' => null, 'delivery_latitude' => null, 'delivery_longitude' => null]);
        Sanctum::actingAs($this->owner);

        $this->postJson("/api/orders/{$order->id}/request-driver", ['vehicle_type' => 'tuktuk'])
            ->assertStatus(422)->assertJsonValidationErrors('destination');

        $this->postJson("/api/orders/{$order->id}/request-driver", [
            'vehicle_type' => 'tuktuk', 'destination' => 'Sinza Mori', 'destination_latitude' => -6.79, 'destination_longitude' => 39.22,
        ])->assertCreated()->assertJsonPath('delivery.vehicle_type', 'tuktuk');

        $this->getJson("/api/orders/{$order->id}/delivery")->assertOk()->assertJsonPath('delivery.vehicle_type', 'tuktuk');
    }

    public function test_strangers_cannot_request_or_see_an_orders_delivery(): void
    {
        $order = $this->order();
        Sanctum::actingAs(User::factory()->create(['role' => 'business_owner']));
        $this->postJson("/api/orders/{$order->id}/request-driver", ['vehicle_type' => 'car'])->assertForbidden();
        $this->getJson("/api/orders/{$order->id}/delivery")->assertForbidden();
    }

    public function test_tracking_shows_searching_then_customer_cancels_and_driver_is_freed(): void
    {
        $driver = $this->driver('motorcycle');
        $order = $this->order();
        $delivery = app(\App\Services\DeliveryRequestService::class)->forOrder($order, $this->buyer, 'motorcycle');

        Sanctum::actingAs($this->buyer);
        $this->getJson("/api/deliveries/{$delivery->id}/tracking")->assertOk()
            ->assertJsonPath('searching', true)->assertJsonPath('offered_to_driver', true)
            ->assertJsonPath('can_cancel', true)->assertJsonPath('transporter', null);

        $this->postJson("/api/deliveries/{$delivery->id}/cancel", ['reason' => 'Changed my mind'])->assertOk();
        $this->assertSame('cancelled', $delivery->fresh()->status);

        // The driver is free for the next request.
        $next = $this->order(['transaction_code' => 'TXNEXT1']);
        $second = app(\App\Services\DeliveryRequestService::class)->forOrder($next, $this->buyer, 'motorcycle');
        $this->assertSame($driver->id, $second->transporter_id);
    }

    public function test_cannot_cancel_after_pickup(): void
    {
        $order = $this->order();
        $delivery = app(\App\Services\DeliveryRequestService::class)->forOrder($order, $this->buyer, 'motorcycle');
        $delivery->update(['status' => 'in_transit']);

        Sanctum::actingAs($this->buyer);
        $this->postJson("/api/deliveries/{$delivery->id}/cancel")->assertStatus(422);
    }

    public function test_customer_rates_the_driver_once_after_delivery(): void
    {
        $driver = $this->driver('motorcycle');
        $order = $this->order();
        $delivery = app(\App\Services\DeliveryRequestService::class)->forOrder($order, $this->buyer, 'motorcycle');

        Sanctum::actingAs($this->buyer);
        $this->postJson("/api/deliveries/{$delivery->id}/rate", ['rating' => 5])->assertStatus(422);

        $delivery->update(['status' => 'delivered']);
        $this->getJson("/api/deliveries/{$delivery->id}/tracking")->assertJsonPath('can_rate', true);
        $this->postJson("/api/deliveries/{$delivery->id}/rate", ['rating' => 4, 'comment' => 'Fast'])->assertOk();
        $this->assertEquals(4.0, (float) $driver->fresh()->ratings);
        $this->postJson("/api/deliveries/{$delivery->id}/rate", ['rating' => 1])->assertStatus(422);
        $this->getJson("/api/deliveries/{$delivery->id}/tracking")->assertJsonPath('can_rate', false)->assertJsonPath('rating', 4);
    }

    public function test_watching_a_request_moves_an_expired_offer_to_the_next_driver(): void
    {
        $first = $this->driver('motorcycle', -6.8161, 39.2804);
        $second = $this->driver('motorcycle', -6.8300, 39.2900);
        $order = $this->order();
        $delivery = app(\App\Services\DeliveryRequestService::class)->forOrder($order, $this->buyer, 'motorcycle');
        $this->assertSame($first->id, $delivery->transporter_id);

        $delivery->update(['offer_expires_at' => now()->subSecond()]);
        Sanctum::actingAs($this->buyer);
        $this->getJson("/api/deliveries/{$delivery->id}/tracking")->assertOk();

        $this->assertSame($second->id, $delivery->fresh()->transporter_id);
    }

    public function test_dispatch_command_offers_waiting_requests(): void
    {
        $order = $this->order();
        $delivery = app(\App\Services\DeliveryRequestService::class)->forOrder($order, $this->buyer, 'motorcycle');
        $this->assertNull($delivery->transporter_id); // nobody online yet

        $driver = $this->driver('motorcycle');
        $this->artisan('deliveries:dispatch')->assertSuccessful();
        $this->assertSame($driver->id, $delivery->fresh()->transporter_id);
    }

    public function test_checkout_saves_the_delivery_choice_with_a_server_side_fee(): void
    {
        $product = Product::factory()->create(['business_id' => $this->shop->id]);
        Sanctum::actingAs($this->buyer);

        $res = $this->postJson('/api/orders/checkout', [
            'items' => [['product_id' => $product->id, 'quantity' => 1]],
            'customer_name' => 'Buyer', 'customer_phone' => '0712000999', 'payment_method' => 'cash',
            'delivery_address' => 'Mikocheni B', 'delivery_requested' => true, 'delivery_vehicle_type' => 'car',
            'delivery_latitude' => -6.77, 'delivery_longitude' => 39.24, 'delivery_fee' => 1,
        ]);
        $res->assertCreated();

        $order = Order::latest('id')->first();
        $this->assertTrue($order->delivery_requested);
        $this->assertSame('car', $order->delivery_vehicle_type);
        $this->assertGreaterThan(3000, $order->delivery_fee); // not the client's 1
    }

    public function test_quote_marks_which_vehicles_can_carry_the_load(): void
    {
        Sanctum::actingAs($this->buyer);
        $res = $this->postJson('/api/deliveries/quote', [
            'business_id' => $this->shop->id, 'destination_latitude' => -6.77, 'destination_longitude' => 39.24, 'load_size' => 'large',
        ])->assertOk();

        $fits = collect($res->json('options'))->pluck('fits', 'vehicle_type');
        $this->assertFalse($fits['motorcycle']);
        $this->assertFalse($fits['car']);
        $this->assertTrue($fits['pickup']);
        $this->assertTrue($fits['truck']);
        $this->assertSame('pickup', $res->json('recommended')); // cheapest that fits
        $this->assertCount(4, $res->json('load_sizes'));
    }

    public function test_checkout_refuses_a_vehicle_too_small_for_the_load(): void
    {
        $product = Product::factory()->create(['business_id' => $this->shop->id]);
        Sanctum::actingAs($this->buyer);
        $payload = [
            'items' => [['product_id' => $product->id, 'quantity' => 1]],
            'customer_name' => 'Buyer', 'customer_phone' => '0712000999', 'payment_method' => 'cash',
            'delivery_requested' => true, 'delivery_latitude' => -6.77, 'delivery_longitude' => 39.24,
        ];

        $this->postJson('/api/orders/checkout', $payload + ['delivery_vehicle_type' => 'motorcycle', 'delivery_load_size' => 'large'])
            ->assertStatus(422)->assertJsonValidationErrors('delivery_vehicle_type');

        $this->postJson('/api/orders/checkout', $payload + ['delivery_vehicle_type' => 'pickup', 'delivery_load_size' => 'large'])->assertCreated();
        $order = Order::latest('id')->first();
        $this->assertSame('large', $order->delivery_load_size);

        // The driver sees how big the load is.
        $delivery = app(\App\Services\DeliveryRequestService::class)->forOrder($order, $this->buyer, 'pickup');
        $this->assertSame('large', $delivery->load_size);
    }

    public function test_admin_changes_a_rate(): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => 'admin']));
        $id = \App\Models\DeliveryRate::where('vehicle_type', 'motorcycle')->value('id');
        $this->putJson("/api/admin/delivery-rates/{$id}", ['base_fare' => 1200, 'per_km' => 600])->assertOk();
        $this->getJson('/api/delivery-rates')->assertOk()->assertJsonPath('data.0.base_fare', 1200);
    }
}
