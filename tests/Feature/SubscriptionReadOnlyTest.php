<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\Subscription;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SubscriptionReadOnlyTest extends TestCase
{
    use RefreshDatabase;

    public function test_expired_subscription_blocks_owner_mutation_but_allows_reads(): void
    {
        $owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $business = Business::factory()->create(['user_id' => $owner->id]);
        $owner->update(['current_business_id' => $business->id]);

        Subscription::create([
            'business_id' => $business->id,
            'user_id' => $owner->id,
            'plan' => 'basic',
            'amount' => 10000,
            'status' => 'expired',
            'start_date' => now()->subDays(40)->toDateString(),
            'end_date' => now()->subDays(10)->toDateString(),
        ]);

        $this->actingAs($owner)
            ->getJson('/api/owner/businesses')
            ->assertOk();

        $this->actingAs($owner)
            ->postJson("/api/owner/businesses/{$business->id}/products", [
                'name' => 'Blocked Product',
                'price' => 1000,
                'quantity' => 1,
            ])
            ->assertStatus(423);
    }
}
