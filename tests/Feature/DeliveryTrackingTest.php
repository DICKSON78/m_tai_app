<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\BuildsTransportFixtures;
use Tests\TestCase;

/** P9 live map: receiver and assigned transporter see the vehicle; nobody else does. */
class DeliveryTrackingTest extends TestCase
{
    use BuildsTransportFixtures, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->buildTransportFixtures();
    }

    public function test_receiver_sees_live_vehicle_position_and_eta(): void
    {
        [$tUser, $t] = $this->makeTransporterUser('Tom', [
            'latitude' => -6.8160, 'longitude' => 39.2803, 'last_location_at' => now(),
        ]);
        $delivery = $this->makeDelivery([
            'transporter_id' => $t->id, 'status' => 'in_transit',
            'pickup_latitude' => -6.8160, 'pickup_longitude' => 39.2803,
            'destination_latitude' => -6.7600, 'destination_longitude' => 39.2500,
        ]);

        $res = $this->actingAs($this->customerUser)->getJson("/api/deliveries/{$delivery->id}/tracking")->assertOk();
        $res->assertJsonPath('vehicle.lat', -6.816)
            ->assertJsonPath('heading_to', 'destination')
            ->assertJsonPath('transporter.full_name', 'Tom')
            ->assertJsonPath('destination.label', 'Arusha');
        $this->assertGreaterThan(5, $res->json('distance_km'));
        $this->assertGreaterThan(0, $res->json('eta_minutes'));

        // Shop owner (receiver side) and the transporter can see it too.
        $this->actingAs($this->owner)->getJson("/api/deliveries/{$delivery->id}/tracking")->assertOk();
        $this->actingAs($tUser)->getJson("/api/deliveries/{$delivery->id}/tracking")->assertOk();

        // Moving the vehicle is reflected on the next poll.
        $this->actingAs($tUser)->postJson('/api/transporter/location', ['latitude' => -6.7700, 'longitude' => 39.2550])->assertOk();
        $this->actingAs($this->customerUser)->getJson("/api/deliveries/{$delivery->id}/tracking")
            ->assertJsonPath('vehicle.lat', -6.77);
    }

    public function test_other_transporters_and_customers_cannot_track(): void
    {
        [, $t] = $this->makeTransporterUser('Tom', ['latitude' => -6.8, 'longitude' => 39.2]);
        [$other] = $this->makeTransporterUser('Other');
        $stranger = User::factory()->create(['role' => 'customer', 'is_active' => true]);
        $delivery = $this->makeDelivery(['transporter_id' => $t->id, 'status' => 'accepted']);

        $this->actingAs($other)->getJson("/api/deliveries/{$delivery->id}/tracking")->assertForbidden();
        $this->actingAs($stranger)->getJson("/api/deliveries/{$delivery->id}/tracking")->assertForbidden();
    }

    public function test_vehicle_hidden_once_delivered(): void
    {
        [, $t] = $this->makeTransporterUser('Tom', ['latitude' => -6.8, 'longitude' => 39.2]);
        $delivery = $this->makeDelivery(['transporter_id' => $t->id, 'status' => 'delivered']);

        $this->actingAs($this->customerUser)->getJson("/api/deliveries/{$delivery->id}/tracking")
            ->assertOk()->assertJsonPath('vehicle', null)->assertJsonPath('transporter.phone', null);
    }
}
