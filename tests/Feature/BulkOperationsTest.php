<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\Expense;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class BulkOperationsTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;
    private Business $business;
    private Business $foreignBusiness;

    protected function setUp(): void
    {
        parent::setUp();

        $this->owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $this->business = Business::factory()->create(['user_id' => $this->owner->id]);

        $foreignOwner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $this->foreignBusiness = Business::factory()->create(['user_id' => $foreignOwner->id]);
    }

    public function test_owner_can_bulk_update_own_product_prices(): void
    {
        $product = Product::factory()->create([
            'business_id' => $this->business->id,
            'selling_price' => 1000,
        ]);

        $this->actingAs($this->owner)
            ->postJson('/api/products/bulk-update-prices', [
                'product_ids' => [$product->id],
                'field' => 'selling_price',
                'action' => 'set',
                'value' => 2500,
            ])
            ->assertOk()
            ->assertJsonPath('updated', 1);

        $this->assertDatabaseHas('products', [
            'id' => $product->id,
            'selling_price' => 2500,
        ]);
    }

    public function test_owner_cannot_bulk_update_foreign_product_prices(): void
    {
        $ownProduct = Product::factory()->create([
            'business_id' => $this->business->id,
            'selling_price' => 1000,
        ]);
        $foreignProduct = Product::factory()->create([
            'business_id' => $this->foreignBusiness->id,
            'selling_price' => 2000,
        ]);

        $this->actingAs($this->owner)
            ->postJson('/api/products/bulk-update-prices', [
                'product_ids' => [$ownProduct->id, $foreignProduct->id],
                'field' => 'selling_price',
                'action' => 'set',
                'value' => 9999,
            ])
            ->assertForbidden();

        $this->assertDatabaseHas('products', [
            'id' => $ownProduct->id,
            'selling_price' => 1000,
        ]);
        $this->assertDatabaseHas('products', [
            'id' => $foreignProduct->id,
            'selling_price' => 2000,
        ]);
    }

    public function test_owner_can_bulk_update_own_order_status(): void
    {
        $order = $this->createOrder($this->business->id);

        $this->actingAs($this->owner)
            ->postJson('/api/orders/bulk-update-status', [
                'order_ids' => [$order->id],
                'status' => 'completed',
            ])
            ->assertOk()
            ->assertJsonPath('updated', 1);

        $this->assertDatabaseHas('orders', [
            'id' => $order->id,
            'status' => 'completed',
        ]);
    }

    public function test_owner_cannot_bulk_update_foreign_order_status(): void
    {
        $foreignOrder = $this->createOrder($this->foreignBusiness->id);

        $this->actingAs($this->owner)
            ->postJson('/api/orders/bulk-update-status', [
                'order_ids' => [$foreignOrder->id],
                'status' => 'completed',
            ])
            ->assertForbidden();

        $this->assertDatabaseHas('orders', [
            'id' => $foreignOrder->id,
            'status' => 'pending',
        ]);
    }

    public function test_owner_can_bulk_delete_own_expenses(): void
    {
        $expense = $this->createExpense($this->business->id);

        $this->actingAs($this->owner)
            ->postJson('/api/expenses/bulk-delete', [
                'expense_ids' => [$expense->id],
            ])
            ->assertOk()
            ->assertJsonPath('deleted', 1);

        $this->assertDatabaseMissing('expenses', ['id' => $expense->id]);
    }

    public function test_owner_cannot_bulk_delete_foreign_expenses(): void
    {
        $foreignExpense = $this->createExpense($this->foreignBusiness->id);

        $this->actingAs($this->owner)
            ->postJson('/api/expenses/bulk-delete', [
                'expense_ids' => [$foreignExpense->id],
            ])
            ->assertForbidden();

        $this->assertDatabaseHas('expenses', ['id' => $foreignExpense->id]);
    }

    private function createOrder(int $businessId): Order
    {
        return Order::create([
            'business_id' => $businessId,
            'transaction_code' => Order::generateTransactionCode(),
            'subtotal' => 5000,
            'total' => 5000,
            'status' => 'pending',
            'payment_status' => 'unpaid',
        ]);
    }

    private function createExpense(int $businessId): Expense
    {
        return Expense::create([
            'business_id' => $businessId,
            'category' => 'transport',
            'description' => 'Bulk delete test',
            'amount' => 1000,
            'type' => 'daily',
            'date' => now()->toDateString(),
        ]);
    }
}
