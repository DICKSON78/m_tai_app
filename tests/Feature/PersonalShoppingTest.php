<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\Customer;
use App\Models\Delivery;
use App\Models\Order;
use App\Models\Product;
use App\Models\Subscription;
use App\Models\User;
use App\Models\Wishlist;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PersonalShoppingTest extends TestCase
{
    use RefreshDatabase;

    public function test_business_owner_can_checkout_personally_with_expired_subscription(): void
    {
        $owner = User::factory()->create([
            'role' => 'business_owner',
            'is_active' => true,
        ]);
        $business = Business::factory()->create([
            'user_id' => $owner->id,
            'status' => 'active',
            'is_published' => true,
        ]);
        $product = Product::factory()->create([
            'business_id' => $business->id,
            'is_published' => true,
            'is_draft' => false,
            'quantity' => 0,
            'selling_price' => 2000,
        ]);

        Subscription::create([
            'business_id' => $business->id,
            'user_id' => $owner->id,
            'plan' => 'monthly',
            'amount' => 50000,
            'status' => 'expired',
            'start_date' => now()->subMonth()->toDateString(),
            'end_date' => now()->subDay()->toDateString(),
        ]);

        $this->actingAs($owner)
            ->withSession(['cart' => [['product_id' => $product->id, 'quantity' => 1]]])
            ->postJson('/api/personal/checkout', [
                'customer_name' => 'Owner Personal Mode',
                'customer_phone' => '0712345678',
                'payment_method' => 'cash',
                'idempotency_key' => 'personal-owner-checkout',
            ])
            ->assertCreated();

        $order = Order::first();

        $this->assertNotNull($order);
        $this->assertDatabaseHas('customers', [
            'id' => $order->customer_id,
            'user_id' => $owner->id,
            'is_guest' => false,
        ]);
        $this->assertDatabaseHas('users', [
            'id' => $owner->id,
            'role' => 'business_owner',
        ]);
    }

    public function test_generic_checkout_by_business_owner_stays_unlinked(): void
    {
        $owner = User::factory()->create([
            'role' => 'business_owner',
            'is_active' => true,
        ]);
        $business = Business::factory()->create([
            'user_id' => $owner->id,
            'status' => 'active',
            'is_published' => true,
        ]);
        $product = Product::factory()->create([
            'business_id' => $business->id,
            'is_published' => true,
            'is_draft' => false,
            'selling_price' => 2000,
        ]);

        $this->actingAs($owner)
            ->withSession(['cart' => [['product_id' => $product->id, 'quantity' => 1]]])
            ->postJson('/api/orders/checkout', [
                'customer_name' => 'POS Customer',
                'customer_phone' => '0711111111',
                'payment_method' => 'cash',
                'customer_type' => 'walk_in',
                'idempotency_key' => 'generic-owner-checkout',
            ])
            ->assertCreated();

        $order = Order::first();

        $this->assertNotNull($order);
        $this->assertDatabaseHas('customers', [
            'id' => $order->customer_id,
            'user_id' => null,
            'is_guest' => true,
        ]);
    }

    public function test_employee_and_transporter_can_use_personal_checkout(): void
    {
        foreach (['employee', 'transporter'] as $index => $role) {
            $user = User::factory()->create([
                'role' => $role,
                'is_active' => true,
            ]);
            $business = Business::factory()->create([
                'status' => 'active',
                'is_published' => true,
            ]);
            $product = Product::factory()->create([
                'business_id' => $business->id,
                'is_published' => true,
                'is_draft' => false,
                'selling_price' => 1500,
            ]);

            $this->actingAs($user)
                ->withSession(['cart' => [['product_id' => $product->id, 'quantity' => 1]]])
                ->postJson('/api/personal/checkout', [
                    'customer_name' => 'Personal '.ucfirst($role),
                    'customer_phone' => sprintf('07123456%02d', $index + 1),
                    'payment_method' => 'cash',
                    'idempotency_key' => 'personal-'.$role.'-checkout',
                ])
                ->assertCreated();

            $this->assertDatabaseHas('users', [
                'id' => $user->id,
                'role' => $role,
            ]);
            $this->assertDatabaseHas('customers', [
                'user_id' => $user->id,
                'is_guest' => false,
            ]);
        }
    }

    public function test_personal_orders_are_readable_without_granting_business_routes(): void
    {
        $owner = User::factory()->create([
            'role' => 'business_owner',
            'is_active' => true,
        ]);
        $business = Business::factory()->create([
            'user_id' => $owner->id,
            'status' => 'active',
            'is_published' => true,
        ]);
        $product = Product::factory()->create([
            'business_id' => $business->id,
            'is_published' => true,
            'is_draft' => false,
            'selling_price' => 2000,
        ]);

        $this->actingAs($owner)
            ->withSession(['cart' => [['product_id' => $product->id, 'quantity' => 1]]])
            ->postJson('/api/personal/checkout', [
                'customer_name' => 'Owner Personal Reads',
                'customer_phone' => '0723456789',
                'payment_method' => 'cash',
                'idempotency_key' => 'personal-owner-reads',
            ])
            ->assertCreated();

        $order = Order::first();

        $this->actingAs($owner)
            ->getJson('/api/personal/orders')
            ->assertOk()
            ->assertJsonPath('data.0.id', $order->id);

        $this->actingAs($owner)
            ->getJson('/api/personal/orders/'.$order->id)
            ->assertOk()
            ->assertJsonPath('id', $order->id);

        $this->actingAs($owner)
            ->getJson('/api/personal/wishlist')
            ->assertOk();

        $this->actingAs($owner)
            ->getJson('/api/owner/orders')
            ->assertOk();

        $customer = User::factory()->create([
            'role' => 'customer',
            'is_active' => true,
        ]);

        $this->actingAs($customer)
            ->getJson('/api/owner/orders')
            ->assertForbidden();
    }

    public function test_personal_store_checkout_links_user_and_preserves_store_scope(): void
    {
        $owner = User::factory()->create([
            'role' => 'business_owner',
            'is_active' => true,
        ]);
        $business = Business::factory()->create([
            'user_id' => $owner->id,
            'status' => 'active',
            'is_published' => true,
        ]);
        $product = Product::factory()->create([
            'business_id' => $business->id,
            'is_published' => true,
            'is_draft' => false,
            'selling_price' => 2000,
        ]);

        $this->actingAs($owner)
            ->withSession(['cart' => [['product_id' => $product->id, 'quantity' => 2]]])
            ->postJson('/api/personal/shops/'.$business->id.'/orders', [
                'customer_name' => 'Owner Storefront Personal',
                'customer_phone' => '0733456789',
                'payment_method' => 'cash',
                'idempotency_key' => 'personal-store-checkout',
            ])
            ->assertCreated();

        $order = Order::first();

        $this->assertDatabaseHas('orders', [
            'id' => $order->id,
            'business_id' => $business->id,
        ]);
        $this->assertDatabaseHas('customers', [
            'id' => $order->customer_id,
            'user_id' => $owner->id,
            'is_guest' => false,
        ]);
    }

    public function test_personal_deliveries_include_every_linked_customer_record(): void
    {
        $owner = User::factory()->create([
            'role' => 'business_owner',
            'is_active' => true,
        ]);
        $firstBusiness = Business::factory()->create(['user_id' => $owner->id]);
        $secondBusiness = Business::factory()->create(['user_id' => $owner->id]);

        $firstCustomer = Customer::create([
            'business_id' => $firstBusiness->id,
            'user_id' => $owner->id,
            'full_name' => 'Owner Personal One',
            'phone' => '0741111111',
            'customer_code' => Customer::generateCustomerCode(),
            'is_guest' => false,
            'customer_type' => 'registered',
        ]);
        $secondCustomer = Customer::create([
            'business_id' => $secondBusiness->id,
            'user_id' => $owner->id,
            'full_name' => 'Owner Personal Two',
            'phone' => '0742222222',
            'customer_code' => Customer::generateCustomerCode(),
            'is_guest' => false,
            'customer_type' => 'registered',
        ]);

        Delivery::create([
            'business_id' => $firstBusiness->id,
            'customer_id' => $firstCustomer->id,
            'goods_category' => 'listed',
            'item_description' => 'First personal delivery',
            'quantity' => 1,
            'pickup_location' => 'Dar es Salaam',
            'destination' => 'Ilala',
            'offered_price' => 5000,
            'status' => 'pending',
        ]);
        Delivery::create([
            'business_id' => $secondBusiness->id,
            'customer_id' => $secondCustomer->id,
            'goods_category' => 'listed',
            'item_description' => 'Second personal delivery',
            'quantity' => 1,
            'pickup_location' => 'Dar es Salaam',
            'destination' => 'Kinondoni',
            'offered_price' => 6000,
            'status' => 'pending',
        ]);

        $this->actingAs($owner)
            ->getJson('/api/personal/deliveries')
            ->assertOk()
            ->assertJsonCount(2, 'data');
    }

    public function test_any_active_user_can_manage_wishlist_through_personal_endpoints(): void
    {
        $owner = User::factory()->create([
            'role' => 'business_owner',
            'is_active' => true,
        ]);
        $business = Business::factory()->create([
            'user_id' => $owner->id,
            'status' => 'active',
            'is_published' => true,
        ]);
        $product = Product::factory()->create([
            'business_id' => $business->id,
            'is_published' => true,
            'is_draft' => false,
        ]);

        $this->actingAs($owner)
            ->postJson('/api/personal/wishlist', ['product_id' => $product->id])
            ->assertCreated();

        $this->assertDatabaseHas('wishlists', [
            'user_id' => $owner->id,
            'product_id' => $product->id,
        ]);

        $this->actingAs($owner)
            ->getJson('/api/personal/wishlist/check/'.$product->id)
            ->assertOk()
            ->assertJson(['is_wishlisted' => true]);

        $this->actingAs($owner)
            ->getJson('/api/personal/wishlist')
            ->assertOk()
            ->assertJsonPath('data.0.product_id', $product->id);

        $wishlist = Wishlist::where('user_id', $owner->id)->where('product_id', $product->id)->firstOrFail();
        $other = User::factory()->create(['role' => 'customer', 'is_active' => true]);

        $this->actingAs($other)
            ->deleteJson('/api/personal/wishlist/'.$wishlist->id)
            ->assertNotFound();

        $this->actingAs($owner)
            ->deleteJson('/api/personal/wishlist/'.$wishlist->id)
            ->assertOk();

        $this->actingAs($owner)
            ->getJson('/api/personal/wishlist/check/'.$product->id)
            ->assertOk()
            ->assertJson(['is_wishlisted' => false]);
    }
}
