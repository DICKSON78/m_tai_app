<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\Customer;
use App\Models\Delivery;
use App\Models\Transporter;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DeliveryCompletionTest extends TestCase
{
    use RefreshDatabase;

    public function test_receiver_can_confirm_delivery_with_completion_code_and_incident_can_be_reported(): void
    {
        $owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $business = Business::factory()->create(['user_id' => $owner->id]);

        $customerUser = User::factory()->create(['role' => 'customer', 'is_active' => true]);
        $customer = Customer::create([
            'business_id' => $business->id,
            'user_id' => $customerUser->id,
            'full_name' => 'Buyer One',
            'phone' => '0711000001',
            'customer_code' => 'CUS-1001',
        ]);

        $transporterUser = User::factory()->create(['role' => 'transporter', 'is_active' => true]);
        $transporter = Transporter::create([
            'user_id' => $transporterUser->id,
            'full_name' => 'Trans One',
            'phone' => '0711000002',
            'vehicle_type' => 'Bajaji',
            'is_available' => true,
        ]);

        $delivery = Delivery::create([
            'business_id' => $business->id,
            'customer_id' => $customer->id,
            'transporter_id' => $transporter->id,
            'goods_category' => 'general',
            'item_description' => 'Box',
            'quantity' => 1,
            'pickup_location' => 'A',
            'destination' => 'B',
            'offered_price' => 5000,
            'status' => 'in_transit',
        ]);

        $issue = $this->actingAs($transporterUser)
            ->postJson("/api/deliveries/{$delivery->id}/completion-code");

        $issue->assertOk()->assertJsonStructure(['completion_code', 'expires_at']);
        $code = $issue->json('completion_code');

        $this->actingAs($customerUser)
            ->postJson("/api/deliveries/{$delivery->id}/confirm-completion", ['completion_code' => '000000'])
            ->assertStatus(422);

        $this->actingAs($customerUser)
            ->postJson("/api/deliveries/{$delivery->id}/confirm-completion", ['completion_code' => $code])
            ->assertOk()
            ->assertJsonPath('delivery.status', 'delivered');

        $this->assertDatabaseHas('deliveries', [
            'id' => $delivery->id,
            'status' => 'delivered',
            'completion_confirmed_by' => $customerUser->id,
        ]);

        $this->actingAs($transporterUser)
            ->postJson("/api/deliveries/{$delivery->id}/incidents", [
                'incident_type' => 'damage',
                'vehicle_condition_percent' => 75,
                'cargo_condition_percent' => 50,
                'description' => 'Box crushed',
                'location' => 'Morogoro Rd',
            ])
            ->assertStatus(201)
            ->assertJsonPath('incident.status', 'reported');

        $this->assertDatabaseHas('delivery_incidents', [
            'delivery_id' => $delivery->id,
            'incident_type' => 'damage',
            'status' => 'reported',
        ]);
    }
}
