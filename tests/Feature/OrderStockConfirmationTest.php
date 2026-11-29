<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\Customer;
use App\Models\Employee;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class OrderStockConfirmationTest extends TestCase
{
    use RefreshDatabase;

    private function createOrder(Business $business, User $customerUser, array $productQuantities): Order
    {
        $customer = Customer::create([
            'business_id' => $business->id,
            'user_id' => $customerUser->id,
            'full_name' => 'Stock Buyer',
            'phone' => '0712345678',
            'customer_code' => Customer::generateCustomerCode(),
        ]);

        $order = Order::create([
            'business_id' => $business->id,
            'customer_id' => $customer->id,
            'transaction_code' => Order::generateTransactionCode(),
            'subtotal' => 1000,
            'discount' => 0,
            'tax' => 0,
            'total' => 1000,
            'status' => 'pending',
            'payment_status' => 'unpaid',
            'stock_status' => 'pending',
        ]);

        foreach ($productQuantities as $productQuantity) {
            $stock = (int) $productQuantity[0];
            $requested = (int) ($productQuantity[1] ?? $stock);

            $product = Product::factory()->create([
                'business_id' => $business->id,
                'quantity' => $stock,
            ]);

            $order->items()->create([
                'product_id' => $product->id,
                'quantity' => $requested,
                'unit_price' => 100,
                'total_price' => $requested * 100,
            ]);
        }

        return $order->load('items');
    }

    public function test_owner_can_confirm_available_partial_and_out_of_stock_items(): void
    {
        $owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $business = Business::factory()->create(['user_id' => $owner->id, 'status' => 'active']);
        $customer = User::factory()->create(['role' => 'customer', 'is_active' => true]);
        $order = $this->createOrder($business, $customer, [[10, 5], [10, 10], [0, 4]]);

        [$available, $partial, $outOfStock] = $order->items;

        $response = $this->actingAs($owner)
            ->postJson("/api/owner/orders/{$order->id}/stock-confirmation", [
                'items' => [
                    ['order_item_id' => $available->id, 'availability' => 'available'],
                    ['order_item_id' => $partial->id, 'availability' => 'partially_available', 'confirmed_quantity' => 6],
                    ['order_item_id' => $outOfStock->id, 'availability' => 'out_of_stock'],
                ],
            ]);

        $response->assertOk()
            ->assertJsonPath('order.stock_status', 'partially_available');

        $this->assertSame(5, $available->product->fresh()->quantity);
        $this->assertSame(4, $partial->product->fresh()->quantity);
        $this->assertSame(0, $outOfStock->product->fresh()->quantity);

        $this->assertDatabaseHas('order_items', [
            'id' => $available->id,
            'availability_status' => 'available',
            'confirmed_quantity' => 5,
            'stock_deducted' => true,
            'deducted_quantity' => 5,
            'confirmed_by' => $owner->id,
        ]);
        $this->assertDatabaseHas('order_items', [
            'id' => $partial->id,
            'availability_status' => 'partially_available',
            'confirmed_quantity' => 6,
            'deducted_quantity' => 6,
        ]);
        $this->assertDatabaseHas('order_items', [
            'id' => $outOfStock->id,
            'availability_status' => 'out_of_stock',
            'confirmed_quantity' => 0,
            'stock_deducted' => false,
            'deducted_quantity' => 0,
        ]);

        $this->assertDatabaseHas('stock_movements', [
            'product_id' => $available->product_id,
            'type' => 'sale',
            'quantity' => 5,
            'reference_type' => 'order',
            'reference_id' => $order->id,
        ]);
        $this->assertDatabaseHas('stock_movements', [
            'product_id' => $partial->product_id,
            'type' => 'sale',
            'quantity' => 6,
            'reference_type' => 'order',
            'reference_id' => $order->id,
        ]);
        $this->assertDatabaseMissing('stock_movements', [
            'product_id' => $outOfStock->product_id,
            'reference_id' => $order->id,
        ]);
    }

    public function test_repeated_stock_confirmation_does_not_deduct_twice(): void
    {
        $owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $business = Business::factory()->create(['user_id' => $owner->id, 'status' => 'active']);
        $customer = User::factory()->create(['role' => 'customer', 'is_active' => true]);
        $order = $this->createOrder($business, $customer, [[10, 5]]);
        $item = $order->items->first();

        $payload = [
            'items' => [
                ['order_item_id' => $item->id, 'availability' => 'available'],
            ],
        ];

        $this->actingAs($owner)->postJson("/api/owner/orders/{$order->id}/stock-confirmation", $payload)->assertOk();
        $this->assertSame(5, $item->product->fresh()->quantity);

        $this->actingAs($owner)->postJson("/api/owner/orders/{$order->id}/stock-confirmation", $payload)->assertOk();
        $this->assertSame(5, $item->product->fresh()->quantity);

        $this->actingAs($owner)
            ->postJson("/api/owner/orders/{$order->id}/stock-confirmation", [
                'items' => [
                    [
                        'order_item_id' => $item->id,
                        'availability' => 'partially_available',
                        'confirmed_quantity' => 3,
                    ],
                ],
            ])
            ->assertOk();

        $this->assertSame(7, $item->product->fresh()->quantity);
        $this->assertDatabaseHas('order_items', [
            'id' => $item->id,
            'deducted_quantity' => 3,
        ]);
    }

    public function test_zero_recorded_stock_can_be_confirmed_without_negative_inventory(): void
    {
        $owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $business = Business::factory()->create(['user_id' => $owner->id, 'status' => 'active']);
        $customer = User::factory()->create(['role' => 'customer', 'is_active' => true]);
        $order = $this->createOrder($business, $customer, [[0, 3]]);
        $item = $order->items->first();

        $this->actingAs($owner)
            ->postJson("/api/owner/orders/{$order->id}/stock-confirmation", [
                'items' => [
                    ['order_item_id' => $item->id, 'availability' => 'available'],
                ],
            ])
            ->assertOk()
            ->assertJsonPath('order.stock_status', 'available');

        $this->assertSame(0, $item->product->fresh()->quantity);
        $this->assertDatabaseHas('order_items', [
            'id' => $item->id,
            'availability_status' => 'available',
            'confirmed_quantity' => 3,
            'stock_deducted' => false,
            'deducted_quantity' => 0,
        ]);
        $this->assertDatabaseMissing('stock_movements', [
            'product_id' => $item->product_id,
            'reference_id' => $order->id,
        ]);
    }

    public function test_employee_can_confirm_stock_but_unrelated_owner_cannot(): void
    {
        $owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $business = Business::factory()->create(['user_id' => $owner->id, 'status' => 'active']);
        $customer = User::factory()->create(['role' => 'customer', 'is_active' => true]);
        $order = $this->createOrder($business, $customer, [[5]]);
        $item = $order->items->first();

        $employeeUser = User::factory()->create(['role' => 'employee', 'is_active' => true]);
        Employee::create([
            'user_id' => $employeeUser->id,
            'business_id' => $business->id,
            'name' => 'Cashier',
            'phone' => '0755555555',
            'position' => 'cashier',
            'salary' => 0,
            'is_active' => true,
        ]);

        $payload = [
            'items' => [
                ['order_item_id' => $item->id, 'availability' => 'available'],
            ],
        ];

        $this->actingAs($employeeUser)
            ->postJson("/api/employee/orders/{$order->id}/stock-confirmation", $payload)
            ->assertOk();

        $otherOwner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        Business::factory()->create(['user_id' => $otherOwner->id, 'status' => 'active']);

        $this->actingAs($otherOwner)
            ->postJson("/api/owner/orders/{$order->id}/stock-confirmation", $payload)
            ->assertStatus(403);
    }

    public function test_cancelling_order_restores_only_deducted_stock(): void
    {
        $owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $business = Business::factory()->create(['user_id' => $owner->id, 'status' => 'active']);
        $customer = User::factory()->create(['role' => 'customer', 'is_active' => true]);
        $order = $this->createOrder($business, $customer, [[10, 3], [4, 4]]);

        [$available, $outOfStock] = $order->items;

        $this->actingAs($owner)
            ->postJson("/api/owner/orders/{$order->id}/stock-confirmation", [
                'items' => [
                    ['order_item_id' => $available->id, 'availability' => 'available'],
                    ['order_item_id' => $outOfStock->id, 'availability' => 'out_of_stock'],
                ],
            ])
            ->assertOk();

        $this->actingAs($customer)
            ->postJson("/api/customer/orders/{$order->id}/cancel")
            ->assertOk();

        $this->assertSame(10, $available->product->fresh()->quantity);
        $this->assertSame(4, $outOfStock->product->fresh()->quantity);
        $this->assertDatabaseHas('order_items', [
            'id' => $available->id,
            'stock_deducted' => false,
            'deducted_quantity' => 0,
        ]);
        $this->assertDatabaseMissing('stock_movements', [
            'product_id' => $outOfStock->product_id,
            'type' => 'sale_return',
            'reference_id' => $order->id,
        ]);
    }
}
