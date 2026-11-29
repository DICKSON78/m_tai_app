<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use App\Models\UserNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CheckoutTest extends TestCase
{
    use RefreshDatabase;

    public function test_guest_can_checkout_with_session_cart(): void
    {
        $owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $business = Business::factory()->create(['user_id' => $owner->id, 'status' => 'active', 'is_published' => true]);
        $product = Product::factory()->create([
            'business_id' => $business->id,
            'is_published' => true,
            'is_draft' => false,
            'quantity' => 10,
            'selling_price' => 3500,
        ]);

        $response = $this->actingAs(User::factory()->create(['role' => 'customer', 'is_active' => true]))
            ->withSession(['cart' => [['product_id' => $product->id, 'quantity' => 2]]])
            ->postJson('/api/orders/checkout', [
                'customer_name' => 'E2E Buyer',
                'customer_phone' => '0712345678',
                'payment_method' => 'mobile_money',
            ]);

        $response->assertStatus(201)
            ->assertJsonPath('total_orders', 1);

        $order = Order::first();
        $this->assertNotNull($order);
        $this->assertEquals('pending', $order->status);
        $this->assertEquals(7000.00, (float) $order->total);
        $this->assertEquals(1, $order->items()->count());
        $this->assertEquals(8, $product->fresh()->quantity);
        $this->assertTrue($order->payments()->where('method', 'mobile_money')->exists());
        $this->assertDatabaseHas('customers', ['phone' => '0712345678']);

        $this->assertNull($this->app['session']->get('cart'));
    }

    public function test_checkout_notifies_business_owner(): void
    {
        $owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $business = Business::factory()->create(['user_id' => $owner->id, 'status' => 'active', 'is_published' => true]);
        $product = Product::factory()->create([
            'business_id' => $business->id,
            'is_published' => true,
            'is_draft' => false,
            'quantity' => 5,
            'selling_price' => 2000,
        ]);

        $response = $this->actingAs(User::factory()->create(['role' => 'customer', 'is_active' => true]))
            ->withSession(['cart' => [['product_id' => $product->id, 'quantity' => 1]]])
            ->postJson('/api/orders/checkout', [
                'customer_name' => 'E2E Buyer',
                'customer_phone' => '0771234567',
                'payment_method' => 'cash',
            ]);

        $response->assertStatus(201);
        $order = Order::first();

        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $owner->id,
            'type' => 'new_order',
        ]);

        $notification = UserNotification::where('user_id', $owner->id)->first();
        $this->assertStringContainsString($order->transaction_code, $notification->message);
    }

    public function test_checkout_links_registered_customer_to_user(): void
    {
        $owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $business = Business::factory()->create(['user_id' => $owner->id, 'status' => 'active', 'is_published' => true]);
        $product = Product::factory()->create([
            'business_id' => $business->id,
            'is_published' => true,
            'is_draft' => false,
            'quantity' => 5,
            'selling_price' => 500,
        ]);

        $customerUser = User::factory()->create(['role' => 'customer', 'is_active' => true]);

        $response = $this->actingAs($customerUser)
            ->withSession(['cart' => [['product_id' => $product->id, 'quantity' => 2]]])
            ->postJson('/api/orders/checkout', [
                'customer_name' => 'Registered Amina',
                'customer_phone' => '0787654321',
                'payment_method' => 'mobile_money',
            ]);

        $response->assertStatus(201);

        $this->assertDatabaseHas('customers', [
            'phone' => '0787654321',
            'user_id' => $customerUser->id,
            'is_guest' => false,
        ]);

        $customer = \App\Models\Customer::where('phone', '0787654321')->first();
        $order = Order::where('customer_id', $customer->id)->first();
        $this->assertNotNull($order);

        // The registered customer sees their own order in history.
        $this->actingAs($customerUser)
            ->getJson('/api/orders')
            ->assertJsonPath('data.0.customer_id', $customer->id);
    }

    public function test_checkout_replays_response_for_same_idempotency_key(): void
    {
        $business = Business::factory()->create([
            'status' => 'active',
            'is_published' => true,
        ]);
        $product = Product::factory()->create([
            'business_id' => $business->id,
            'is_published' => true,
            'is_draft' => false,
            'quantity' => 10,
            'selling_price' => 3500,
        ]);
        $customerUser = User::factory()->create(['role' => 'customer', 'is_active' => true]);

        $payload = [
            'customer_name' => 'Idempotent Buyer',
            'customer_phone' => '0711111111',
            'payment_method' => 'cash',
        ];

        $first = $this->actingAs($customerUser)
            ->withSession(['cart' => [['product_id' => $product->id, 'quantity' => 1]]])
            ->withHeader('Idempotency-Key', 'checkout-key-1')
            ->postJson('/api/orders/checkout', $payload);

        $first->assertStatus(201)->assertJsonPath('total_orders', 1);
        $firstOrderId = $first->json('orders.0.id');

        // The cart has been cleared; replay must still return the stored response.
        $second = $this->actingAs($customerUser)
            ->postJson('/api/orders/checkout', $payload + ['idempotency_key' => 'checkout-key-1']);

        $second->assertStatus(201)
            ->assertJsonPath('total_orders', 1)
            ->assertJsonPath('orders.0.id', $firstOrderId);

        $this->assertSame(1, Order::count());
        $this->assertSame(9, $product->fresh()->quantity);
    }

    public function test_checkout_rejects_suspended_business(): void
    {
        $business = Business::factory()->create([
            'status' => 'suspended',
            'is_published' => true,
        ]);
        $product = Product::factory()->create([
            'business_id' => $business->id,
            'is_published' => true,
            'is_draft' => false,
            'quantity' => 5,
            'selling_price' => 2000,
        ]);

        $this->actingAs(User::factory()->create(['role' => 'customer', 'is_active' => true]))
            ->withSession(['cart' => [['product_id' => $product->id, 'quantity' => 1]]])
            ->postJson('/api/orders/checkout', [
                'customer_name' => 'Blocked Buyer',
                'customer_phone' => '0722222222',
                'payment_method' => 'cash',
            ])
            ->assertStatus(422);

        $this->assertSame(0, Order::count());
        $this->assertSame(5, $product->fresh()->quantity);
    }

    public function test_checkout_rejects_unpublished_business(): void
    {
        $business = Business::factory()->create([
            'status' => 'active',
            'is_published' => false,
        ]);
        $product = Product::factory()->create([
            'business_id' => $business->id,
            'is_published' => true,
            'is_draft' => false,
            'quantity' => 5,
            'selling_price' => 2000,
        ]);

        $this->actingAs(User::factory()->create(['role' => 'customer', 'is_active' => true]))
            ->withSession(['cart' => [['product_id' => $product->id, 'quantity' => 1]]])
            ->postJson('/api/orders/checkout', [
                'customer_name' => 'Blocked Buyer',
                'customer_phone' => '0733333333',
                'payment_method' => 'cash',
            ])
            ->assertStatus(422);

        $this->assertSame(0, Order::count());
    }

    public function test_checkout_rejects_stale_client_price(): void
    {
        $business = Business::factory()->create([
            'status' => 'active',
            'is_published' => true,
        ]);
        $product = Product::factory()->create([
            'business_id' => $business->id,
            'is_published' => true,
            'is_draft' => false,
            'quantity' => 5,
            'selling_price' => 3500,
        ]);

        $this->actingAs(User::factory()->create(['role' => 'customer', 'is_active' => true]))
            ->withSession(['cart' => [[
                'product_id' => $product->id,
                'quantity' => 1,
                'price' => 1000,
            ]]])
            ->postJson('/api/orders/checkout', [
                'customer_name' => 'Stale Price Buyer',
                'customer_phone' => '0744444444',
                'payment_method' => 'cash',
            ])
            ->assertStatus(422)
            ->assertJsonPath('message', "The price for '{$product->name}' has changed. Please review your cart and try again.");

        $this->assertSame(0, Order::count());
    }

    public function test_checkout_uses_catalog_price_for_selected_price_type(): void
    {
        $business = Business::factory()->create([
            'status' => 'active',
            'is_published' => true,
        ]);
        $product = Product::factory()->create([
            'business_id' => $business->id,
            'is_published' => true,
            'is_draft' => false,
            'quantity' => 5,
            'selling_price' => 3500,
            'retail_price' => 4200,
        ]);

        $this->actingAs(User::factory()->create(['role' => 'customer', 'is_active' => true]))
            ->withSession(['cart' => [['product_id' => $product->id, 'quantity' => 2]]])
            ->postJson('/api/orders/checkout', [
                'customer_name' => 'Retail Buyer',
                'customer_phone' => '0755555555',
                'payment_method' => 'cash',
                'price_type' => 'retail',
            ])
            ->assertStatus(201);

        $order = Order::first();
        $this->assertNotNull($order);
        $this->assertEquals(8400.00, (float) $order->total);
        $this->assertEquals(4200.00, (float) $order->items()->first()->unit_price);
    }
}