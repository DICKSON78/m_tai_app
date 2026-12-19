<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Create Order §8: 30-day out-of-stock visibility; discontinued is separate; nothing is deleted. */
class OutOfStockVisibilityTest extends TestCase
{
    use RefreshDatabase;

    public function test_zero_stock_stays_orderable_for_29_days_then_hides_without_deletion(): void
    {
        $owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $shop = Business::factory()->create(['user_id' => $owner->id, 'status' => 'active', 'is_published' => true]);
        $soap = Product::factory()->create(['business_id' => $shop->id, 'name' => 'Soap Bar', 'is_published' => true, 'is_draft' => false, 'quantity' => 3]);

        $soap->update(['quantity' => 0]);
        $this->assertNotNull($soap->fresh()->out_of_stock_since);
        $this->assertDatabaseHas('audit_logs', ['action' => 'product_out_of_stock', 'model_id' => $soap->id]);

        $listed = fn () => collect($this->getJson("/api/public/shops/{$shop->id}/products?include_out_of_stock=1&search=Soap")->json('data'))->pluck('id');

        $this->travel(29)->days();
        $this->assertTrue($listed()->contains($soap->id), 'Day 29: still listed for Create Order');
        $this->assertTrue($soap->fresh()->isOrderable());

        $this->travel(2)->days();
        $this->assertFalse($listed()->contains($soap->id), 'Day 31: hidden');
        $this->assertFalse($soap->fresh()->isOrderable());
        $this->assertDatabaseHas('products', ['id' => $soap->id, 'deleted_at' => null]);

        // Replenished → visible again, timer cleared.
        $soap->fresh()->increment('quantity', 5);
        $this->assertNull($soap->fresh()->out_of_stock_since);
        $this->assertTrue($listed()->contains($soap->id));
    }

    public function test_discontinued_is_hidden_even_with_stock_and_set_by_owner(): void
    {
        $owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $shop = Business::factory()->create(['user_id' => $owner->id, 'status' => 'active', 'is_published' => true]);
        $item = Product::factory()->create(['business_id' => $shop->id, 'name' => 'Old Juice', 'is_published' => true, 'is_draft' => false, 'quantity' => 10]);

        $this->actingAs($owner)->putJson("/api/owner/products/{$item->id}", ['is_discontinued' => true])->assertOk();
        $this->assertTrue($item->fresh()->is_discontinued);
        $this->assertFalse($item->fresh()->isOrderable());
        $ids = collect($this->getJson("/api/public/shops/{$shop->id}/products?include_out_of_stock=1")->json('data'))->pluck('id');
        $this->assertFalse($ids->contains($item->id));
        $this->assertSame(10, $item->fresh()->quantity);
    }
}
