<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\Delivery;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class RestoreTest extends TestCase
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

    public function test_owner_only_lists_own_trashed_deliveries(): void
    {
        $ownDelivery = $this->createTrashedDelivery($this->business->id);
        $this->createTrashedDelivery($this->foreignBusiness->id);

        $this->actingAs($this->owner)
            ->getJson('/api/deliveries/trashed')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $ownDelivery->id);
    }

    public function test_owner_can_restore_own_delivery(): void
    {
        $delivery = $this->createTrashedDelivery($this->business->id);

        $this->actingAs($this->owner)
            ->postJson('/api/deliveries/'.$delivery->id.'/restore')
            ->assertOk();

        $this->assertDatabaseHas('deliveries', [
            'id' => $delivery->id,
            'deleted_at' => null,
        ]);
    }

    public function test_owner_cannot_restore_foreign_delivery(): void
    {
        $delivery = $this->createTrashedDelivery($this->foreignBusiness->id);

        $this->actingAs($this->owner)
            ->postJson('/api/deliveries/'.$delivery->id.'/restore')
            ->assertNotFound();

        $this->assertSoftDeleted('deliveries', ['id' => $delivery->id]);
    }

    public function test_owner_cannot_force_delete_foreign_delivery(): void
    {
        $delivery = $this->createTrashedDelivery($this->foreignBusiness->id);

        $this->actingAs($this->owner)
            ->deleteJson('/api/deliveries/'.$delivery->id.'/force-delete')
            ->assertNotFound();

        $this->assertSoftDeleted('deliveries', ['id' => $delivery->id]);
    }

    private function createTrashedDelivery(int $businessId): Delivery
    {
        $delivery = Delivery::create([
            'business_id' => $businessId,
            'goods_category' => 'sealed',
            'item_description' => 'Restore test delivery',
            'quantity' => 1,
            'pickup_location' => 'Dar es Salaam',
            'destination' => 'Arusha',
            'offered_price' => 10000,
            'status' => 'pending',
        ]);
        $delivery->delete();

        return $delivery;
    }
}
