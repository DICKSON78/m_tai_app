<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Create Order §9: bound to user + store, read-only, revocable, audited. */
class TrustedStockViewTest extends TestCase
{
    use RefreshDatabase;

    public function test_owner_issues_code_bound_to_one_customer_who_sees_availability_only(): void
    {
        $owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $shop = Business::factory()->create(['user_id' => $owner->id]);
        $rice = Product::factory()->create(['business_id' => $shop->id, 'name' => 'Rice', 'is_published' => true, 'is_draft' => false, 'quantity' => 40, 'buying_price' => 1800]);
        Product::factory()->create(['business_id' => $shop->id, 'name' => 'Soap', 'is_published' => true, 'is_draft' => false, 'quantity' => 0]);
        $trusted = User::factory()->create(['role' => 'customer', 'is_active' => true, 'email' => 'trusted@example.com']);
        $other = User::factory()->create(['role' => 'customer', 'is_active' => true]);

        $res = $this->actingAs($owner)->postJson("/api/owner/businesses/{$shop->id}/trusted-access", ['customer' => 'trusted@example.com'])
            ->assertCreated();
        $code = $res->json('code');
        $this->assertMatchesRegularExpression('/^[A-Z0-9]{4}-[A-Z0-9]{4}$/', $code);
        $this->assertDatabaseMissing('trusted_stock_access', ['code_hash' => $code]);

        // Another customer cannot use it.
        $this->actingAs($other)->postJson("/api/shops/{$shop->id}/trusted-view", ['code' => $code])->assertStatus(422);

        $view = $this->actingAs($trusted)->postJson("/api/shops/{$shop->id}/trusted-view", ['code' => strtolower($code)])->assertOk();
        $view->assertJsonPath('read_only', true)
            ->assertJsonFragment(['name' => 'Rice', 'status' => 'in_stock'])
            ->assertJsonFragment(['name' => 'Soap', 'status' => 'out_of_stock']);
        $this->assertStringNotContainsString('1800', $view->getContent());
        $this->assertArrayNotHasKey('quantity', $view->json('items.0'));
        $this->assertDatabaseHas('audit_logs', ['action' => 'trusted_stock_access_used']);

        // Revoked → no longer works.
        $accessId = $res->json('access.id');
        $this->actingAs($owner)->deleteJson("/api/owner/businesses/{$shop->id}/trusted-access/{$accessId}")->assertOk();
        $this->actingAs($trusted)->postJson("/api/shops/{$shop->id}/trusted-view", ['code' => $code])->assertStatus(422);

        // Other owners cannot manage this shop's codes.
        $stranger = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $this->actingAs($stranger)->getJson("/api/owner/businesses/{$shop->id}/trusted-access")->assertForbidden();
        $this->assertSame(40, $rice->fresh()->quantity);
    }
}
