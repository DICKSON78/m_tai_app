<?php

namespace Tests\Feature;

use App\Models\Delivery;
use App\Models\DeliveryFeeEvent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\BuildsTransportFixtures;
use Tests\TestCase;

/** Transport spec §5–8, D-12 */
class CargoShiftingTest extends TestCase
{
    use BuildsTransportFixtures, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->buildTransportFixtures();
    }

    public function test_full_breakdown_to_second_leg_completion_chain(): void
    {
        [$firstUser, $first] = $this->makeTransporterUser('First');
        [$secondUser, $second] = $this->makeTransporterUser('Second');
        $leg1 = $this->makeDelivery(['transporter_id' => $first->id, 'status' => 'in_transit']);

        $code1 = $this->actingAs($this->customerUser)->postJson("/api/deliveries/{$leg1->id}/completion-code")->json('completion_code');

        $incidentId = $this->actingAs($firstUser)->postJson("/api/deliveries/{$leg1->id}/incidents", [
            'incident_type' => 'breakdown', 'vehicle_condition_percent' => 25, 'cargo_status' => 'safe', 'location' => 'Chalinze',
        ])->json('incident.id');

        // Cannot shift before approval.
        $this->actingAs($this->admin)->postJson("/api/admin/incidents/{$incidentId}/shift", ['note' => 'x'])
            ->assertStatus(422);
        // Only admin may approve.
        $this->actingAs($firstUser)->postJson("/api/admin/incidents/{$incidentId}/review", [
            'status' => 'approved_for_shifting', 'note' => 'ok',
        ])->assertForbidden();

        $this->actingAs($this->admin)->postJson("/api/admin/incidents/{$incidentId}/review", [
            'status' => 'approved_for_shifting', 'note' => 'Perishable goods; shift now',
        ])->assertOk();

        $leg2Id = $this->actingAs($this->admin)->postJson("/api/admin/incidents/{$incidentId}/shift", [
            'note' => 'Shift approved', 'offered_price' => 20000,
        ])->assertCreated()->json('leg.id');

        $leg1->refresh();
        $leg2 = Delivery::findOrFail($leg2Id);
        $this->assertSame('transferred', $leg1->status);
        $this->assertNotNull($leg1->transferred_at);
        $this->assertSame($leg1->id, $leg2->parent_delivery_id);
        $this->assertSame($incidentId, $leg2->incident_id);
        $this->assertSame(2, $leg2->leg_number);
        $this->assertSame('Chalinze', $leg2->pickup_location);
        $this->assertSame($leg1->order_id, $leg2->order_id);
        $this->assertSame('in_progress', $leg1->incidents()->first()->status);

        // First leg's code is invalid and the first leg can never be completed.
        $this->actingAs($firstUser)->postJson("/api/deliveries/{$leg1->id}/confirm-completion", ['completion_code' => $code1])
            ->assertStatus(422);

        // Second transporter takes the new leg (explicit selection by receiver).
        $this->actingAs($this->customerUser)->postJson("/api/deliveries/{$leg2->id}/select-transporter", ['transporter_id' => $second->id])
            ->assertOk();
        $this->actingAs($secondUser)->postJson("/api/deliveries/{$leg2->id}/accept")->assertOk();

        $this->actingAs($secondUser)->postJson("/api/deliveries/{$leg2->id}/handover-report", [
            'cargo_condition_percent' => 25, 'cargo_status' => 'damaged', 'notes' => 'One carton wet', 'shifting_fee' => 30000,
        ])->assertCreated();

        // Fees: reported -> approved; deduction only after responsibility and within approved amount.
        $this->actingAs($this->admin)->postJson("/api/admin/incidents/{$incidentId}/fees", [
            'decision' => 'approved', 'amount' => 25000, 'reason' => 'Receipts checked',
        ])->assertCreated();
        $this->actingAs($this->admin)->postJson("/api/admin/incidents/{$incidentId}/responsibility", [
            'responsible_party' => 'first_transporter', 'reason' => 'Poor maintenance', 'deduction_amount' => 40000,
        ])->assertStatus(422);
        $this->actingAs($this->admin)->postJson("/api/admin/incidents/{$incidentId}/responsibility", [
            'responsible_party' => 'first_transporter', 'reason' => 'Poor maintenance', 'deduction_amount' => 25000,
        ])->assertOk();

        $types = DeliveryFeeEvent::orderBy('id')->pluck('type')->all();
        $this->assertSame(['shifting_fee_reported', 'shifting_fee_approved', 'deduction_approved'], $types);
        $this->assertEquals(30000, DeliveryFeeEvent::where('type', 'shifting_fee_reported')->value('amount'));

        // New code for leg 2, completed by the second transporter.
        $this->actingAs($secondUser)->putJson("/api/deliveries/{$leg2->id}/status", ['status' => 'in_transit'])->assertOk();
        $code2 = $this->actingAs($this->customerUser)->postJson("/api/deliveries/{$leg2->id}/completion-code")->json('completion_code');
        $this->actingAs($secondUser)->postJson("/api/deliveries/{$leg2->id}/confirm-completion", ['completion_code' => $code2])
            ->assertOk()->assertJsonPath('delivery.status', 'delivered');

        // Chain: receiver sees both legs; second transporter only their own leg.
        $this->actingAs($this->customerUser)->getJson("/api/deliveries/{$leg2->id}/chain")
            ->assertOk()->assertJsonCount(2, 'legs');
        $this->actingAs($secondUser)->getJson("/api/deliveries/{$leg2->id}/chain")
            ->assertOk()->assertJsonCount(1, 'legs')->assertJsonPath('legs.0.id', $leg2->id);
        $this->actingAs($this->admin)->getJson("/api/admin/incidents/{$incidentId}")
            ->assertOk()->assertJsonCount(2, 'legs');
    }

    public function test_deduction_requires_first_transporter_and_disputed_blocks_approval(): void
    {
        [$firstUser, $first] = $this->makeTransporterUser('First');
        $leg1 = $this->makeDelivery(['transporter_id' => $first->id, 'status' => 'in_transit']);
        $incidentId = $this->actingAs($firstUser)->postJson("/api/deliveries/{$leg1->id}/incidents", [
            'incident_type' => 'breakdown', 'location' => 'Kibaha',
        ])->json('incident.id');

        $this->actingAs($firstUser)->postJson("/api/incidents/{$incidentId}/dispute", [
            'subject' => 'cost', 'reason' => 'Not my fault',
        ])->assertOk();

        $this->actingAs($this->admin)->postJson("/api/admin/incidents/{$incidentId}/fees", [
            'decision' => 'approved', 'amount' => 1000, 'reason' => 'x',
        ])->assertStatus(422);

        $this->actingAs($this->admin)->postJson("/api/admin/incidents/{$incidentId}/review", [
            'status' => 'under_review',
        ])->assertOk();
        $this->actingAs($this->admin)->postJson("/api/admin/incidents/{$incidentId}/fees", [
            'decision' => 'approved', 'amount' => 1000, 'reason' => 'x',
        ])->assertCreated();
        $this->actingAs($this->admin)->postJson("/api/admin/incidents/{$incidentId}/responsibility", [
            'responsible_party' => 'none', 'reason' => 'Road conditions', 'deduction_amount' => 500,
        ])->assertStatus(422);
    }

    public function test_initial_loading_cost_needs_customer_verification(): void
    {
        [$tUser, $t] = $this->makeTransporterUser();
        $delivery = $this->makeDelivery(['transporter_id' => $t->id, 'status' => 'accepted']);

        $this->actingAs($this->customerUser)->postJson("/api/deliveries/{$delivery->id}/loading-cost/verify")
            ->assertStatus(422);
        $this->actingAs($tUser)->postJson("/api/deliveries/{$delivery->id}/loading-cost", ['amount' => 15000])->assertOk();
        $this->actingAs($tUser)->postJson("/api/deliveries/{$delivery->id}/loading-cost/verify")->assertForbidden();

        $this->actingAs($this->customerUser)->postJson("/api/deliveries/{$delivery->id}/loading-cost/dispute", [])
            ->assertStatus(422)->assertJsonValidationErrors('reason');
        $this->actingAs($this->customerUser)->postJson("/api/deliveries/{$delivery->id}/loading-cost/verify")
            ->assertOk();

        $this->assertSame($this->customerUser->id, $delivery->fresh()->loading_cost_verified_by);
        $this->actingAs($tUser)->postJson("/api/deliveries/{$delivery->id}/loading-cost", ['amount' => 99999])
            ->assertStatus(422);
    }
}
