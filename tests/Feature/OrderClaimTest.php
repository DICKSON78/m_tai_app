<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\Customer;
use App\Models\Employee;
use App\Models\Order;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Requirements §8: claims, packaging stages, no double claim. */
class OrderClaimTest extends TestCase
{
    use RefreshDatabase;

    private function staff(Business $business, string $name): User
    {
        $user = User::factory()->create(['role' => 'employee', 'is_active' => true, 'name' => $name]);
        Employee::create([
            'user_id' => $user->id, 'business_id' => $business->id, 'name' => $name,
            'phone' => '07'.rand(10000000, 99999999), 'position' => 'cashier', 'salary' => 0, 'is_active' => true,
        ]);

        return $user;
    }

    public function test_two_attendants_cannot_claim_the_same_order(): void
    {
        $owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $business = Business::factory()->create(['user_id' => $owner->id]);
        $customer = Customer::create(['business_id' => $business->id, 'full_name' => 'C', 'phone' => '0711000000', 'customer_code' => 'C-1']);
        $order = Order::create([
            'business_id' => $business->id, 'customer_id' => $customer->id,
            'transaction_code' => Order::generateTransactionCode(), 'subtotal' => 1000, 'discount' => 0, 'tax' => 0,
            'total' => 1000, 'status' => 'pending', 'payment_status' => 'unpaid',
        ]);
        $john = $this->staff($business, 'John');
        $asha = $this->staff($business, 'Asha');
        $outsider = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);

        $this->actingAs($outsider)->postJson("/api/owner/orders/{$order->id}/claim")->assertForbidden();

        $this->actingAs($john)->postJson("/api/employee/orders/{$order->id}/claim")
            ->assertOk()->assertJsonPath('order.claimer.name', 'John')->assertJsonPath('order.packaging_stage', 'preparing');
        $this->actingAs($asha)->postJson("/api/employee/orders/{$order->id}/claim")
            ->assertStatus(409)->assertJsonPath('claimed_by.name', 'John');

        // Only the claimer advances stages; stages never go backwards.
        $this->actingAs($asha)->postJson("/api/employee/orders/{$order->id}/stage", ['stage' => 'packed'])->assertStatus(409);
        $this->actingAs($john)->postJson("/api/employee/orders/{$order->id}/stage", ['stage' => 'ready'])
            ->assertOk()->assertJsonPath('order.packaging_stage', 'ready');
        $this->assertNotNull($order->fresh()->stage_completed_at);
        $this->actingAs($john)->postJson("/api/employee/orders/{$order->id}/stage", ['stage' => 'preparing'])->assertStatus(422);

        // Owner can release; then another attendant can claim.
        $this->actingAs($asha)->postJson("/api/employee/orders/{$order->id}/release")->assertForbidden();
        $this->actingAs($owner)->postJson("/api/owner/orders/{$order->id}/release")->assertOk();
        $this->actingAs($asha)->postJson("/api/employee/orders/{$order->id}/claim")->assertOk();

        $this->assertDatabaseHas('audit_logs', ['action' => 'order_claimed', 'model_id' => $order->id, 'user_id' => $john->id]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'order_released', 'model_id' => $order->id, 'user_id' => $owner->id]);

        $this->actingAs($owner)->getJson('/api/owner/orders')->assertOk()->assertJsonPath('data.0.claimer.name', 'Asha');
    }
}
