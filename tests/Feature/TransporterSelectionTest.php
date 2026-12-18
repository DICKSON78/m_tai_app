<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\BuildsTransportFixtures;
use Tests\TestCase;

/** D-09: customer-visible transporter selection, no hidden reassignment. */
class TransporterSelectionTest extends TestCase
{
    use BuildsTransportFixtures, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->buildTransportFixtures();
    }

    public function test_receiver_sees_ranked_list_and_selects_transporter(): void
    {
        [, $far] = $this->makeTransporterUser('Far', ['latitude' => -6.90, 'longitude' => 39.30]);
        [$nearUser, $near] = $this->makeTransporterUser('Near', ['latitude' => -6.8221, 'longitude' => 39.2861]);
        [, $offline] = $this->makeTransporterUser('Offline', ['is_online' => false]);
        [, $inactive] = $this->makeTransporterUser('Inactive', ['is_active' => false]);

        $delivery = $this->makeDelivery(['pickup_latitude' => -6.8220, 'pickup_longitude' => 39.2860]);

        $res = $this->actingAs($this->customerUser)->getJson("/api/deliveries/{$delivery->id}/transporters")->assertOk();
        $ids = collect($res->json('data'))->pluck('id')->all();
        $this->assertSame([$near->id, $far->id, $offline->id], $ids);
        $this->assertTrue($res->json('data.0.suggested'));
        $this->assertNotContains($inactive->id, $ids);
        $this->assertArrayNotHasKey('phone', $res->json('data.0'));

        $this->actingAs($this->customerUser)->postJson("/api/deliveries/{$delivery->id}/select-transporter", [
            'transporter_id' => $far->id,
        ])->assertOk();

        $delivery->refresh();
        $this->assertSame($far->id, $delivery->transporter_id);
        $this->assertSame('pending', $delivery->status);
        $this->assertNotNull($delivery->offer_expires_at);
        $this->assertFalse($delivery->auto_dispatched);

        // Chosen transporter must still accept explicitly.
        $this->actingAs($nearUser)->postJson("/api/deliveries/{$delivery->id}/accept")->assertStatus(422);
        $this->assertSame($far->id, $delivery->fresh()->transporter_id);
    }

    public function test_only_receiver_may_select_and_only_while_pending(): void
    {
        [$tUser, $t] = $this->makeTransporterUser();
        $delivery = $this->makeDelivery();

        $this->actingAs($tUser)->getJson("/api/deliveries/{$delivery->id}/transporters")->assertForbidden();
        $this->actingAs($tUser)->postJson("/api/deliveries/{$delivery->id}/select-transporter", ['transporter_id' => $t->id])
            ->assertForbidden();

        $delivery->update(['status' => 'accepted', 'transporter_id' => $t->id]);
        $this->actingAs($this->owner)->postJson("/api/deliveries/{$delivery->id}/select-transporter", ['transporter_id' => $t->id])
            ->assertStatus(422);
    }
}
