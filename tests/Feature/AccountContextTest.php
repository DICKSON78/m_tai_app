<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\Subscription;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AccountContextTest extends TestCase
{
    use RefreshDatabase;

    public function test_account_context_requires_authentication(): void
    {
        $this->getJson('/api/account-context')->assertUnauthorized();
    }

    public function test_customer_context_has_no_business_or_subscription(): void
    {
        $user = User::factory()->create([
            'role' => 'customer',
            'is_active' => true,
        ]);

        $this->actingAs($user)
            ->getJson('/api/account-context')
            ->assertOk()
            ->assertJsonPath('user.id', $user->id)
            ->assertJsonPath('user.role', 'customer')
            ->assertJsonPath('user.user_code', $user->user_code)
            ->assertJsonCount(0, 'businesses')
            ->assertJsonPath('latest_subscription', null);
    }

    public function test_owner_context_exposes_only_safe_business_and_subscription_fields(): void
    {
        $owner = User::factory()->create([
            'role' => 'business_owner',
            'is_active' => true,
        ]);

        $business = Business::factory()->create([
            'user_id' => $owner->id,
            'status' => 'active',
            'is_published' => true,
            'payment_code' => 'SECRET-PAYMENT-CODE',
            'bank_account_number' => 'SECRET-BANK-ACCOUNT',
        ]);

        $owner->update(['current_business_id' => $business->id]);

        $subscription = Subscription::create([
            'business_id' => $business->id,
            'user_id' => $owner->id,
            'plan' => 'monthly',
            'amount' => 50000,
            'status' => 'active',
            'start_date' => now()->toDateString(),
            'end_date' => now()->addMonth()->toDateString(),
        ]);

        $response = $this->actingAs($owner)
            ->getJson('/api/account-context')
            ->assertOk()
            ->assertJsonPath('user.id', $owner->id)
            ->assertJsonPath('user.current_business_id', $business->id)
            ->assertJsonPath('businesses.0.id', $business->id)
            ->assertJsonPath('businesses.0.business_code', $business->business_code)
            ->assertJsonPath('businesses.0.status', 'active')
            ->assertJsonPath('latest_subscription.id', $subscription->id)
            ->assertJsonPath('latest_subscription.status', 'active')
            ->assertJsonPath('latest_subscription.plan', 'monthly');

        $payload = $response->getContent();

        $this->assertStringNotContainsString('SECRET-PAYMENT-CODE', $payload);
        $this->assertStringNotContainsString('SECRET-BANK-ACCOUNT', $payload);
        $this->assertStringNotContainsString('buying_price', $payload);
    }
}
