<?php

namespace Tests\Feature;

use App\Models\Delivery;
use App\Models\DeliveryIncident;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\Concerns\BuildsTransportFixtures;
use Tests\TestCase;

/** Transport spec §3–4, §9–11 */
class IncidentWorkflowTest extends TestCase
{
    use BuildsTransportFixtures, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->buildTransportFixtures();
        Storage::fake('public');
    }

    public function test_driver_reports_breakdown_with_full_form_and_evidence(): void
    {
        [$tUser, $t] = $this->makeTransporterUser('Driver', ['plate_number' => 'T123ABC']);
        $delivery = $this->makeDelivery(['transporter_id' => $t->id, 'status' => 'in_transit']);

        $res = $this->actingAs($tUser)->post("/api/deliveries/{$delivery->id}/incidents", [
            'incident_type' => 'breakdown',
            'vehicle_condition_percent' => 25,
            'cargo_condition_percent' => 0,
            'cargo_status' => 'safe',
            'location' => 'Chalinze',
            'latitude' => -6.63,
            'longitude' => 38.35,
            'description' => 'Engine failure',
            'evidence' => [UploadedFile::fake()->image('truck.jpg')],
        ], ['Accept' => 'application/json']);

        $res->assertCreated()
            ->assertJsonPath('incident.status', 'submitted')
            ->assertJsonPath('incident.cargo_condition_percent', 0)
            ->assertJsonPath('incident.vehicle_identifier', 'T123ABC')
            ->assertJsonPath('incident.reporter_role', 'transporter');

        $incident = DeliveryIncident::first();
        $this->assertStringStartsWith('INC-', $incident->reference_no);
        $this->assertCount(1, $incident->evidence);
        Storage::disk('public')->assertExists($incident->evidence->first()->path);

        // A breakdown report never creates a shifting job by itself.
        $this->assertSame(1, Delivery::count());
        $this->assertSame('in_transit', $delivery->fresh()->status);
    }

    public function test_validation_rules_follow_spec(): void
    {
        [$tUser, $t] = $this->makeTransporterUser();
        $delivery = $this->makeDelivery(['transporter_id' => $t->id, 'status' => 'in_transit']);

        $this->actingAs($tUser)->postJson("/api/deliveries/{$delivery->id}/incidents", [
            'incident_type' => 'other', 'location' => 'X',
        ])->assertStatus(422)->assertJsonValidationErrors('description');

        $this->actingAs($tUser)->postJson("/api/deliveries/{$delivery->id}/incidents", [
            'incident_type' => 'accident', 'location' => 'X', 'vehicle_condition_percent' => 0,
        ])->assertStatus(422)->assertJsonValidationErrors('vehicle_condition_percent');

        $this->actingAs($tUser)->postJson("/api/deliveries/{$delivery->id}/incidents", [
            'incident_type' => 'theft',
        ])->assertStatus(422)->assertJsonValidationErrors('location');
    }

    public function test_witness_can_report_by_reference_without_gaining_delivery_access(): void
    {
        [, $t] = $this->makeTransporterUser();
        $delivery = $this->makeDelivery(['transporter_id' => $t->id, 'status' => 'in_transit']);
        $witness = User::factory()->create(['role' => 'customer', 'is_active' => true]);

        $this->actingAs($witness)->postJson('/api/incidents', [
            'delivery_reference' => (string) $delivery->id,
            'incident_type' => 'accident',
            'location' => 'Morogoro Rd',
            'cargo_status' => 'unknown',
        ])->assertCreated()->assertJsonPath('incident.reporter_role', 'witness');

        $this->actingAs($witness)->getJson("/api/deliveries/{$delivery->id}")->assertForbidden();
        $this->actingAs($witness)->getJson("/api/deliveries/{$delivery->id}/incidents")->assertForbidden();
        $this->actingAs($witness)->getJson('/api/incidents/mine')->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_review_flow_more_info_response_dispute_and_history(): void
    {
        [$tUser, $t] = $this->makeTransporterUser();
        $delivery = $this->makeDelivery(['transporter_id' => $t->id, 'status' => 'in_transit']);
        $incidentId = $this->actingAs($tUser)->postJson("/api/deliveries/{$delivery->id}/incidents", [
            'incident_type' => 'accident', 'location' => 'Mlandizi',
        ])->json('incident.id');

        // Non-admin cannot review.
        $this->actingAs($this->owner)->postJson("/api/admin/incidents/{$incidentId}/review", ['status' => 'under_review'])
            ->assertForbidden();

        $this->actingAs($this->admin)->postJson("/api/admin/incidents/{$incidentId}/review", [
            'status' => 'more_info_required',
        ])->assertStatus(422)->assertJsonValidationErrors('note');

        $this->actingAs($this->admin)->postJson("/api/admin/incidents/{$incidentId}/review", [
            'status' => 'more_info_required', 'note' => 'Send photos of the cargo',
        ])->assertOk()->assertJsonPath('data.status', 'more_info_required');

        $this->actingAs($this->customerUser)->postJson("/api/incidents/{$incidentId}/respond", ['note' => 'x'])
            ->assertForbidden();

        $this->actingAs($tUser)->postJson("/api/incidents/{$incidentId}/respond", [
            'note' => 'Cargo is fine', 'cargo_status' => 'safe',
        ])->assertOk()->assertJsonPath('data.status', 'under_review')->assertJsonPath('data.cargo_status', 'safe');

        $this->actingAs($this->customerUser)->postJson("/api/incidents/{$incidentId}/dispute", [
            'subject' => 'cargo_condition', 'reason' => 'Box is dented',
        ])->assertOk()->assertJsonPath('data.status', 'disputed');

        $show = $this->actingAs($this->admin)->getJson("/api/admin/incidents/{$incidentId}")->assertOk();
        $actions = collect($show->json('data.updates'))->pluck('action')->all();
        $this->assertSame(['submitted', 'review', 'reporter_response', 'disputed'], $actions);

        // History rows keep old values instead of overwriting.
        $response = collect($show->json('data.updates'))->firstWhere('action', 'reporter_response');
        $this->assertSame('unknown', $response['old_values']['cargo_status']);
    }

    public function test_resolved_incident_is_locked_and_admin_list_filters(): void
    {
        [$tUser, $t] = $this->makeTransporterUser();
        $delivery = $this->makeDelivery(['transporter_id' => $t->id, 'status' => 'in_transit']);
        $incidentId = $this->actingAs($tUser)->postJson("/api/deliveries/{$delivery->id}/incidents", [
            'incident_type' => 'theft', 'location' => 'Ubungo',
        ])->json('incident.id');

        $this->actingAs($this->admin)->postJson("/api/admin/incidents/{$incidentId}/review", [
            'status' => 'resolved', 'note' => 'Police report filed',
        ])->assertOk();
        $this->actingAs($this->admin)->postJson("/api/admin/incidents/{$incidentId}/review", [
            'status' => 'under_review',
        ])->assertStatus(422);

        $this->actingAs($this->admin)->getJson('/api/admin/incidents?status=resolved')
            ->assertOk()->assertJsonCount(1, 'data');
        $this->actingAs($this->admin)->getJson('/api/admin/incidents?status=submitted')
            ->assertOk()->assertJsonCount(0, 'data');
    }
}
