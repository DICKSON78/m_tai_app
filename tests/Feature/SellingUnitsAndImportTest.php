<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Tests\TestCase;

/** Create Order §2–§4 (units) and §3 (Excel upload, this store only). */
class SellingUnitsAndImportTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private Business $shop;

    private Product $water;

    protected function setUp(): void
    {
        parent::setUp();
        $this->owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $this->shop = Business::factory()->create(['user_id' => $this->owner->id, 'status' => 'active', 'is_published' => true]);
        $this->water = Product::factory()->create([
            'business_id' => $this->shop->id, 'name' => 'Drinking Water 1 Litre', 'unit' => 'Piece',
            'is_published' => true, 'is_draft' => false, 'selling_price' => 500, 'quantity' => 100,
        ]);
    }

    private function registerUnits(): array
    {
        return $this->actingAs($this->owner)->putJson("/api/owner/products/{$this->water->id}/units", ['units' => [
            ['unit_label' => 'Piece', 'price' => 500, 'is_default' => true],
            ['unit_label' => 'Carton', 'price' => 10000, 'pack_size' => 24],
        ]])->assertOk()->json('data');
    }

    public function test_units_have_their_own_price_and_orders_record_the_unit(): void
    {
        $units = collect($this->registerUnits())->keyBy('unit_label');

        $listing = $this->getJson("/api/public/shops/{$this->shop->id}/products?include_out_of_stock=1")->assertOk();
        $this->assertCount(2, $listing->json('data.0.units'));

        $buyer = User::factory()->create(['role' => 'customer', 'is_active' => true]);
        $res = $this->actingAs($buyer)->postJson("/api/personal/shops/{$this->shop->id}/orders", [
            'items' => [
                ['product_id' => $this->water->id, 'quantity' => 2, 'product_unit_id' => $units['Carton']['id'], 'price' => 10000],
                ['product_id' => $this->water->id, 'quantity' => 3, 'product_unit_id' => $units['Piece']['id']],
            ],
            'customer_name' => 'Buyer', 'customer_phone' => '0711222333', 'payment_method' => 'cash',
        ])->assertCreated();

        $order = Order::with('items')->latest('id')->first();
        $this->assertEquals(21500, (float) $order->subtotal);
        $carton = $order->items->firstWhere('unit_label', 'Carton');
        $this->assertEquals(10000, (float) $carton->unit_price);
        $this->assertSame(24, $carton->pack_size);

        // Wrong price for the chosen unit is rejected (no silent multiplication).
        $this->actingAs($buyer)->postJson("/api/personal/shops/{$this->shop->id}/orders", [
            'items' => [['product_id' => $this->water->id, 'quantity' => 1, 'product_unit_id' => $units['Carton']['id'], 'price' => 500 * 24]],
            'customer_name' => 'Buyer', 'customer_phone' => '0711222333', 'payment_method' => 'cash',
        ])->assertStatus(422);

        // Confirming 2 cartons deducts 48 pieces because the owner set the pack size.
        $this->actingAs($this->owner)->postJson("/api/owner/orders/{$order->id}/stock-confirmation", ['items' => [
            ['order_item_id' => $carton->id, 'availability' => 'available', 'confirmed_quantity' => 2],
            ['order_item_id' => $order->items->firstWhere('unit_label', 'Piece')->id, 'availability' => 'available', 'confirmed_quantity' => 3],
        ]])->assertOk();
        $this->assertSame(100 - 48 - 3, $this->water->fresh()->quantity);
    }

    public function test_unit_from_another_product_is_rejected(): void
    {
        $this->registerUnits();
        $other = Product::factory()->create(['business_id' => $this->shop->id, 'name' => 'Soap', 'is_published' => true, 'is_draft' => false, 'selling_price' => 800, 'quantity' => 5]);
        $buyer = User::factory()->create(['role' => 'customer', 'is_active' => true]);
        $cartonId = $this->water->units()->where('unit_label', 'Carton')->value('id');

        $this->actingAs($buyer)->postJson("/api/personal/shops/{$this->shop->id}/orders", [
            'items' => [['product_id' => $other->id, 'quantity' => 1, 'product_unit_id' => $cartonId]],
            'customer_name' => 'Buyer', 'customer_phone' => '0711222333', 'payment_method' => 'cash',
        ])->assertStatus(422);
    }

    public function test_excel_import_matches_only_this_store_and_saves_nothing(): void
    {
        $this->registerUnits();
        $otherShop = Business::factory()->create(['status' => 'active', 'is_published' => true]);
        Product::factory()->create(['business_id' => $otherShop->id, 'name' => 'Cooking Oil', 'is_published' => true, 'is_draft' => false, 'quantity' => 9]);
        $buyer = User::factory()->create(['role' => 'customer', 'is_active' => true]);

        $csv = "product,size,unit,qty\nDrinking Water,1 Litre,Carton,2\nCooking Oil,,,1\nDrinking Water,1 Litre,Crate,1\nDrinking Water 1 Litre,,,abc\n";
        $file = UploadedFile::fake()->createWithContent('order.csv', $csv);

        $res = $this->actingAs($buyer)->post("/api/shops/{$this->shop->id}/orders/import", ['file' => $file], ['Accept' => 'application/json'])->assertOk();
        $rows = collect($res->json('rows'));
        $this->assertSame(['matched', 'not_listed', 'unit_not_registered', 'invalid_quantity'], $rows->pluck('status')->all());
        $this->assertSame('Carton', $rows[0]['unit']['unit_label']);
        $this->assertEquals(10000, $rows[0]['unit']['price']);
        $this->assertSame(1, $res->json('summary.matched'));
        $this->assertSame(0, Order::count());

        $this->getJson("/api/public/shops/{$this->shop->id}/order-template")->assertOk()->assertHeader('Content-Type', 'text/csv; charset=UTF-8');
    }
}
