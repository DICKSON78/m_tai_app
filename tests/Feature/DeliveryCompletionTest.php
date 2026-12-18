<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\BuildsTransportFixtures;
use Tests\TestCase;

/** Transport spec §7 / D-10: receiver holds the code; transporter enters it after inspection. */
class DeliveryCompletionTest extends TestCase
{
    use BuildsTransportFixtures, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->buildTransportFixtures();
    }

    public function test_receiver_issues_code_and_transporter_completes_with_it(): void
    {
        [$tUser, $t] = $this->makeTransporterUser();
        $delivery = $this->makeDelivery(['transporter_id' => $t->id, 'status' => 'in_transit']);

        // Transporter cannot issue the code.
        $this->actingAs($tUser)->postJson("/api/deliveries/{$delivery->id}/completion-code")->assertForbidden();

        $issue = $this->actingAs($this->customerUser)->postJson("/api/deliveries/{$delivery->id}/completion-code");
        $issue->assertOk()->assertJsonStructure(['completion_code', 'expires_at', 'notice']);
        $code = $issue->json('completion_code');

        // Code is stored encrypted, not in plain text.
        $this->assertNotEquals($code, \DB::table('deliveries')->where('id', $delivery->id)->value('completion_code'));

        // Transporter never sees the code in delivery payloads.
        $this->actingAs($tUser)->getJson("/api/deliveries/{$delivery->id}")
            ->assertOk()
            ->assertJsonMissingPath('completion_code')
            ->assertJsonPath('has_active_completion_code', true);
        $this->actingAs($tUser)->getJson('/api/deliveries/my')->assertOk()->assertDontSee($code);

        // Receiver can see it again.
        $this->actingAs($this->customerUser)->getJson("/api/personal/deliveries/{$delivery->id}")
            ->assertOk()->assertJsonPath('completion_code', $code);

        // Customer cannot "self-confirm"; only the transporter enters the code.
        $this->actingAs($this->customerUser)
            ->postJson("/api/deliveries/{$delivery->id}/confirm-completion", ['completion_code' => $code])
            ->assertForbidden();

        $this->actingAs($tUser)
            ->postJson("/api/deliveries/{$delivery->id}/confirm-completion", ['completion_code' => '000000'])
            ->assertStatus(422);

        $this->actingAs($tUser)
            ->postJson("/api/deliveries/{$delivery->id}/confirm-completion", ['completion_code' => $code])
            ->assertOk()
            ->assertJsonPath('delivery.status', 'delivered');

        $this->assertDatabaseHas('deliveries', [
            'id' => $delivery->id,
            'status' => 'delivered',
            'completion_confirmed_by' => $tUser->id,
        ]);

        // Single use.
        $this->actingAs($tUser)
            ->postJson("/api/deliveries/{$delivery->id}/confirm-completion", ['completion_code' => $code])
            ->assertStatus(422);
    }

    public function test_transporter_cannot_mark_delivered_without_code_on_any_endpoint(): void
    {
        [$tUser, $t] = $this->makeTransporterUser();
        $delivery = $this->makeDelivery(['transporter_id' => $t->id, 'status' => 'in_transit']);

        $this->actingAs($tUser)->putJson("/api/deliveries/{$delivery->id}/status", ['status' => 'delivered'])
            ->assertStatus(422)->assertJsonPath('requires_completion_code', true);
        $this->actingAs($tUser)->postJson("/api/transporter/deliveries/{$delivery->id}/status", ['status' => 'delivered'])
            ->assertStatus(422);
        $this->actingAs($this->owner)
            ->postJson("/api/owner/businesses/{$this->business->id}/deliveries/{$delivery->id}/status", ['status' => 'delivered'])
            ->assertStatus(422);

        $this->assertDatabaseHas('deliveries', ['id' => $delivery->id, 'status' => 'in_transit']);
    }

    public function test_expired_code_is_rejected_and_admin_can_invalidate(): void
    {
        [$tUser, $t] = $this->makeTransporterUser();
        $delivery = $this->makeDelivery(['transporter_id' => $t->id, 'status' => 'in_transit']);

        $code = $this->actingAs($this->customerUser)
            ->postJson("/api/deliveries/{$delivery->id}/completion-code")->json('completion_code');

        $this->travel(25)->hours();
        $this->actingAs($tUser)
            ->postJson("/api/deliveries/{$delivery->id}/confirm-completion", ['completion_code' => $code])
            ->assertStatus(422);
        $this->travelBack();

        $code = $this->actingAs($this->customerUser)
            ->postJson("/api/deliveries/{$delivery->id}/completion-code")->json('completion_code');
        $this->actingAs($this->admin)
            ->postJson("/api/admin/deliveries/{$delivery->id}/completion-code/invalidate")->assertOk();
        $this->actingAs($tUser)
            ->postJson("/api/deliveries/{$delivery->id}/confirm-completion", ['completion_code' => $code])
            ->assertStatus(422);
    }

    public function test_shop_can_close_own_delivery_without_transporter(): void
    {
        $delivery = $this->makeDelivery(['status' => 'in_transit']);

        $this->actingAs($this->owner)
            ->postJson("/api/owner/businesses/{$this->business->id}/deliveries/{$delivery->id}/status", ['status' => 'delivered'])
            ->assertOk();
    }
}
