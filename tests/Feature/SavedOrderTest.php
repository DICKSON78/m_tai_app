<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Create Order §7 */
class SavedOrderTest extends TestCase
{
    use RefreshDatabase;

    public function test_templates_are_scoped_by_customer_and_store_and_hidden_items_are_preserved(): void
    {
        $buyer = User::factory()->create(['role' => 'customer', 'is_active' => true]);
        $other = User::factory()->create(['role' => 'customer', 'is_active' => true]);
        $storeA = Business::factory()->create();
        $storeB = Business::factory()->create();
        $rice = Product::factory()->create(['business_id' => $storeA->id, 'is_published' => true, 'is_draft' => false, 'selling_price' => 2000]);
        $soap = Product::factory()->create(['business_id' => $storeA->id, 'is_published' => true, 'is_draft' => false, 'selling_price' => 1200]);
        $foreign = Product::factory()->create(['business_id' => $storeB->id, 'is_published' => true, 'is_draft' => false]);

        // No cross-store lines.
        $this->actingAs($buyer)->postJson("/api/shops/{$storeA->id}/saved-orders", [
            'name' => 'Monthly', 'items' => [['product_id' => $foreign->id, 'quantity' => 1]],
        ])->assertStatus(422);

        $id = $this->actingAs($buyer)->postJson("/api/shops/{$storeA->id}/saved-orders", [
            'name' => 'Monthly Groceries',
            'items' => [['product_id' => $rice->id, 'quantity' => 10], ['product_id' => $soap->id, 'quantity' => 2, 'unit_label' => 'dozen']],
        ])->assertCreated()->assertJsonCount(2, 'data.items')->json('data.id');

        // Only this store's lists, only this customer's lists.
        $this->actingAs($buyer)->getJson("/api/shops/{$storeA->id}/saved-orders")->assertOk()->assertJsonCount(1, 'data');
        $this->actingAs($buyer)->getJson("/api/shops/{$storeB->id}/saved-orders")->assertOk()->assertJsonCount(0, 'data');
        $this->actingAs($other)->getJson("/api/shops/{$storeA->id}/saved-orders")->assertOk()->assertJsonCount(0, 'data');
        $this->actingAs($other)->getJson("/api/saved-orders/{$id}")->assertNotFound();
        $this->actingAs($other)->deleteJson("/api/saved-orders/{$id}")->assertNotFound();

        // Product hidden later: kept in the template, excluded from the orderable list.
        $soap->update(['is_published' => false]);
        $this->actingAs($buyer)->getJson("/api/saved-orders/{$id}")
            ->assertOk()
            ->assertJsonCount(1, 'data.items')
            ->assertJsonCount(1, 'data.hidden_items')
            ->assertJsonPath('data.hidden_items.0.product_id', $soap->id);

        // Save Changes keeps the hidden line but rejects adding new unlisted ones.
        $this->actingAs($buyer)->putJson("/api/saved-orders/{$id}", [
            'items' => [['product_id' => $rice->id, 'quantity' => 5], ['product_id' => $soap->id, 'quantity' => 2]],
        ])->assertOk()->assertJsonPath('data.items.0.quantity', 5);

        $this->actingAs($buyer)->putJson("/api/saved-orders/{$id}", [
            'items' => [['product_id' => $foreign->id, 'quantity' => 1]],
        ])->assertStatus(422);

        $this->actingAs($buyer)->deleteJson("/api/saved-orders/{$id}")->assertOk();
        $this->assertDatabaseCount('saved_orders', 0);
        $this->assertDatabaseHas('products', ['id' => $soap->id]);
    }
}
