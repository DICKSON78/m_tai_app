<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\Customer;
use App\Models\Delivery;
use App\Models\DeliveryFeeEvent;
use App\Models\Order;
use App\Models\Product;
use App\Models\ProductImage;
use App\Models\Transporter;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TransporterWalletTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private Transporter $transporter;

    private Business $business;

    private Customer $customer;

    protected function setUp(): void
    {
        parent::setUp();
        $owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $this->business = Business::factory()->create(['user_id' => $owner->id]);
        $this->customer = Customer::create([
            'business_id' => $this->business->id, 'full_name' => 'Wallet Customer', 'phone' => '0712000000', 'customer_code' => 'CTM-000009',
        ]);
        $this->user = User::factory()->create(['role' => 'transporter', 'is_active' => true]);
        $this->transporter = Transporter::create([
            'user_id' => $this->user->id, 'full_name' => 'Wallet Driver', 'phone' => '0755000999',
            'vehicle_type' => 'pickup', 'plate_number' => 'T123ABC', 'is_active' => true,
        ]);
    }

    private function delivery(array $extra): Delivery
    {
        return Delivery::create(array_merge([
            'business_id' => $this->business->id, 'customer_id' => $this->customer->id, 'goods_category' => 'sealed',
            'item_description' => 'Box', 'quantity' => 1, 'pickup_location' => 'Kariakoo', 'destination' => 'Mikocheni',
            'offered_price' => 20000, 'status' => 'delivered', 'transporter_id' => $this->transporter->id,
        ], $extra));
    }

    public function test_wallet_sums_delivered_jobs_uses_agreed_price_and_subtracts_deductions(): void
    {
        $this->delivery(['offered_price' => 20000]);
        $this->delivery(['offered_price' => 30000, 'counter_price' => 35000, 'counter_status' => 'accepted']);
        $this->delivery(['offered_price' => 10000, 'counter_price' => 50000, 'counter_status' => 'declined']);
        $active = $this->delivery(['offered_price' => 15000, 'status' => 'in_transit']);
        $this->delivery(['offered_price' => 99000, 'status' => 'cancelled']);
        DeliveryFeeEvent::create(['delivery_id' => $active->id, 'type' => 'deduction_approved', 'amount' => 5000, 'reason' => 'Shifting cost', 'created_at' => now()]);

        $res = $this->actingAs($this->user)->getJson('/api/transporter/wallet')->assertOk();

        $this->assertEquals(65000, $res->json('total_earned'));
        $this->assertEquals(5000, $res->json('deductions'));
        $this->assertEquals(60000, $res->json('net'));
        $this->assertEquals(65000, $res->json('today'));
        $this->assertEquals(15000, $res->json('pending'));
        $this->assertSame(3, $res->json('completed_jobs'));
        $this->assertCount(7, $res->json('last_7_days'));
        $this->assertEquals(65000, $res->json('last_7_days.6.amount'));
    }

    public function test_wallet_is_only_for_transporters(): void
    {
        $customer = User::factory()->create(['role' => 'customer', 'is_active' => true]);
        $this->actingAs($customer)->getJson('/api/transporter/wallet')->assertNotFound();
    }

    public function test_delivery_lists_carry_the_cargo_photo(): void
    {
        $product = Product::factory()->create(['business_id' => $this->business->id]);
        ProductImage::create(['product_id' => $product->id, 'image_path' => 'products/rice.png', 'is_primary' => true, 'sort_order' => 0]);
        $order = Order::create([
            'business_id' => $this->business->id, 'customer_id' => $this->customer->id, 'transaction_code' => 'TXN-W1',
            'subtotal' => 1000, 'discount' => 0, 'tax' => 0, 'total' => 1000, 'status' => 'pending', 'payment_status' => 'unpaid',
        ]);
        $order->items()->create(['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 1000, 'total_price' => 1000]);
        $this->delivery(['order_id' => $order->id, 'status' => 'in_transit']);

        $res = $this->actingAs($this->user)->getJson('/api/transporter/deliveries')->assertOk();
        $this->assertStringEndsWith('/storage/products/rice.png', $res->json('data.0.cover_image'));
    }
}
