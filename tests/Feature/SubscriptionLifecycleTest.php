<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\Customer;
use App\Models\Order;
use App\Models\Product;
use App\Models\Subscription;
use App\Models\User;
use App\Services\SubscriptionLifecycle;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Requirements §9–10, D-17 */
class SubscriptionLifecycleTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private Business $shop;

    private Product $product;

    protected function setUp(): void
    {
        parent::setUp();
        $this->owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $this->shop = Business::factory()->create(['user_id' => $this->owner->id, 'business_name' => 'Duka Moja']);
        $this->product = Product::factory()->create([
            'business_id' => $this->shop->id, 'is_published' => true, 'is_draft' => false,
            'selling_price' => 1000, 'quantity' => 10,
        ]);
    }

    private function subscriptionEnding(string $endDate, string $status = 'active'): void
    {
        Subscription::create([
            'business_id' => $this->shop->id, 'user_id' => $this->owner->id, 'plan' => 'basic',
            'amount' => 10000, 'status' => $status,
            'start_date' => CarbonImmutable::parse($endDate)->subMonth()->toDateString(), 'end_date' => $endDate,
        ]);
    }

    public function test_states_follow_eat_cutoff(): void
    {
        $this->subscriptionEnding('2026-12-10');
        $lifecycle = fn () => (new SubscriptionLifecycle)->stateFor($this->shop)['state'];

        $this->travelTo(CarbonImmutable::parse('2026-12-10 23:59:00', 'Africa/Dar_es_Salaam'));
        $this->assertSame('active', $lifecycle());
        $this->travelTo(CarbonImmutable::parse('2026-12-11 00:00:01', 'Africa/Dar_es_Salaam'));
        $this->assertSame('grace', $lifecycle());
        $this->travelTo(CarbonImmutable::parse('2026-12-14 23:00:00', 'Africa/Dar_es_Salaam'));
        $this->assertSame('grace', $lifecycle());
        $this->travelTo(CarbonImmutable::parse('2026-12-15 00:00:01', 'Africa/Dar_es_Salaam'));
        $this->assertSame('warning', $lifecycle());
        $this->travelTo(CarbonImmutable::parse('2026-12-17 23:59:59', 'Africa/Dar_es_Salaam'));
        $this->assertSame('warning', $lifecycle());
        $this->travelTo(CarbonImmutable::parse('2026-12-18 00:00:01', 'Africa/Dar_es_Salaam'));
        $this->assertSame('dormant', $lifecycle());
    }

    public function test_warning_shop_shows_closure_notice_with_actual_date(): void
    {
        $this->subscriptionEnding('2026-12-10');
        $this->travelTo(CarbonImmutable::parse('2026-12-16 10:00', 'Africa/Dar_es_Salaam'));

        $this->getJson("/api/public/shops/{$this->shop->id}")
            ->assertOk()
            ->assertJsonPath('closure_notice.dormant_at_display', '17 Dec 2026, 23:59 EAT');
        $this->getJson("/api/public/shops/{$this->shop->id}/products")
            ->assertOk()
            ->assertJsonPath('closure_notice.dormant_at_display', '17 Dec 2026, 23:59 EAT');
        $this->getJson('/api/public/shops/search')->assertOk()->assertJsonCount(1, 'data');
        // Req §14: same notice is available to the checkout screen.
        $this->getJson("/api/public/shops/{$this->shop->id}/closure-notice")
            ->assertOk()
            ->assertJsonPath('closure_notice.dormant_at_display', '17 Dec 2026, 23:59 EAT');
    }

    public function test_dormant_shop_is_hidden_and_rejects_new_orders_but_records_survive_renewal(): void
    {
        $this->subscriptionEnding('2026-11-01');
        $buyer = User::factory()->create(['role' => 'customer', 'is_active' => true]);

        $this->getJson('/api/public/shops/search')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson("/api/public/shops/{$this->shop->id}")->assertNotFound();
        $this->getJson('/api/public/products')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson("/api/public/shop/products/{$this->product->id}")->assertNotFound();

        $this->actingAs($buyer)
            ->postJson("/api/personal/shops/{$this->shop->id}/orders", [
                'items' => [['product_id' => $this->product->id, 'quantity' => 1]],
                'customer_name' => 'Buyer', 'customer_phone' => '0711222333', 'payment_method' => 'cash',
            ])->assertStatus(422)->assertJsonPath('shop_state', 'dormant');
        $this->assertSame(10, $this->product->fresh()->quantity);

        // Renewal restores visibility; records were never deleted.
        $this->subscriptionEnding(now()->addMonth()->toDateString());
        $this->getJson('/api/public/shops/search')->assertOk()->assertJsonCount(1, 'data');
        $this->assertDatabaseHas('products', ['id' => $this->product->id]);
    }

    public function test_dormant_owner_can_still_shop_personally_elsewhere(): void
    {
        $this->subscriptionEnding('2026-11-01');
        $otherOwner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $other = Business::factory()->create(['user_id' => $otherOwner->id]);
        $item = Product::factory()->create([
            'business_id' => $other->id, 'is_published' => true, 'is_draft' => false, 'selling_price' => 500,
        ]);

        $this->actingAs($this->owner)
            ->postJson("/api/personal/shops/{$other->id}/orders", [
                'items' => [['product_id' => $item->id, 'quantity' => 1]],
                'customer_name' => 'Owner', 'customer_phone' => '0711444555', 'payment_method' => 'cash',
            ])->assertCreated();

        // ...but cannot mutate their own dormant business.
        $this->owner->update(['current_business_id' => $this->shop->id]);
        $this->actingAs($this->owner)
            ->postJson("/api/owner/businesses/{$this->shop->id}/products", ['name' => 'X', 'price' => 1, 'quantity' => 1])
            ->assertStatus(423);
    }

    private function orderCreatedAt(string $when): Order
    {
        $customer = Customer::firstOrCreate(
            ['business_id' => $this->shop->id, 'phone' => '0711000000'],
            ['full_name' => 'C', 'customer_code' => 'C-1']
        );
        $order = Order::create([
            'business_id' => $this->shop->id, 'customer_id' => $customer->id,
            'transaction_code' => Order::generateTransactionCode(), 'subtotal' => 1000, 'discount' => 0, 'tax' => 0,
            'total' => 1000, 'status' => 'pending', 'payment_status' => 'unpaid',
        ]);
        $order->forceFill(['created_at' => $when])->saveQuietly();

        return $order->fresh();
    }

    /** Req §10/§14 (P9): dormant shops still fulfil orders placed before dormancy. */
    public function test_dormant_owner_can_fulfil_existing_orders_only(): void
    {
        $this->subscriptionEnding('2026-11-01'); // dormant from 8 Nov 2026 23:59 EAT
        $this->travelTo(CarbonImmutable::parse('2026-12-19 10:00', 'Africa/Dar_es_Salaam'));
        $this->owner->update(['current_business_id' => $this->shop->id]);
        $old = $this->orderCreatedAt('2026-11-05 09:00:00');

        $this->actingAs($this->owner)->postJson("/api/owner/orders/{$old->id}/claim")->assertOk();
        $this->actingAs($this->owner)->postJson("/api/owner/orders/{$old->id}/stage", ['stage' => 'ready'])->assertOk();

        // Delivery for the existing order is fulfilment too; a delivery not tied to an order is new business.
        $this->actingAs($this->owner)->postJson("/api/owner/businesses/{$this->shop->id}/deliveries", [
            'order_id' => $old->id, 'customer_id' => $old->customer_id, 'goods_category' => 'sealed',
            'item_description' => 'Box', 'quantity' => 1, 'pickup_location' => 'Kariakoo',
            'destination' => 'Mikocheni', 'offered_price' => 5000,
        ])->assertCreated();
        $this->actingAs($this->owner)->postJson("/api/owner/businesses/{$this->shop->id}/deliveries", [
            'customer_id' => $old->customer_id, 'goods_category' => 'sealed',
            'item_description' => 'Box', 'quantity' => 1, 'pickup_location' => 'Kariakoo',
            'destination' => 'Mikocheni', 'offered_price' => 5000,
        ])->assertStatus(423);

        // Catalogue and stock stay read-only.
        $this->actingAs($this->owner)
            ->postJson("/api/owner/businesses/{$this->shop->id}/products", ['name' => 'X', 'price' => 1, 'quantity' => 1])
            ->assertStatus(423);
    }
}
