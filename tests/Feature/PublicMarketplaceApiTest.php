<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\Product;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PublicMarketplaceApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_public_products_exclude_private_business_and_inventory_fields(): void
    {
        $business = Business::factory()->create([
            'status' => 'active',
            'is_published' => true,
            'payment_code' => 'SECRET-PAY-123',
            'bank_account_number' => 'SECRET-ACC-456',
            'opening_capital' => 987654,
            'settings' => ['tax_rate' => 5],
        ]);

        Product::factory()->create([
            'business_id' => $business->id,
            'is_published' => true,
            'is_draft' => false,
            'quantity' => 8,
            'buying_price' => 1234,
            'selling_price' => 3500,
        ]);

        $response = $this->getJson('/api/public/products')->assertOk();
        $product = $response->json('data.0');

        $this->assertNotNull($product);
        $this->assertSame(3500.0, (float) $product['selling_price']);
        $this->assertTrue($product['in_stock']);

        foreach (['buying_price', 'quantity', 'low_stock_threshold', 'reorder_quantity', 'is_track_stock'] as $field) {
            $this->assertArrayNotHasKey($field, $product);
        }

        $businessData = $product['business'];
        foreach (['payment_code', 'bank_account_number', 'opening_capital', 'settings', 'suspension_reason'] as $field) {
            $this->assertArrayNotHasKey($field, $businessData);
        }
    }

    public function test_public_shop_response_excludes_private_business_fields(): void
    {
        $business = Business::factory()->create([
            'status' => 'active',
            'is_published' => true,
            'payment_code' => 'SECRET-PAY-789',
            'bank_account_number' => 'SECRET-ACC-012',
            'opening_capital' => 555555,
            'settings' => ['margin' => 0.4],
        ]);

        Product::factory()->create([
            'business_id' => $business->id,
            'is_published' => true,
            'is_draft' => false,
            'quantity' => 4,
            'buying_price' => 900,
        ]);

        $response = $this->getJson('/api/public/shops/'.$business->id)->assertOk();
        $shop = $response->json('data') ?? $response->json();

        foreach (['payment_code', 'bank_account_number', 'opening_capital', 'settings', 'user_id'] as $field) {
            $this->assertArrayNotHasKey($field, $shop);
        }

        $this->assertArrayHasKey('products', $shop);
        $this->assertArrayNotHasKey('buying_price', $shop['products'][0]);
    }

    public function test_suspended_and_unpublished_shops_are_not_publicly_available(): void
    {
        $suspended = Business::factory()->create([
            'status' => 'suspended',
            'is_published' => true,
        ]);
        $unpublished = Business::factory()->create([
            'status' => 'active',
            'is_published' => false,
        ]);
        $visible = Business::factory()->create([
            'status' => 'active',
            'is_published' => true,
        ]);

        foreach ([$suspended, $unpublished] as $business) {
            $this->getJson('/api/public/shops/'.$business->id)->assertNotFound();
            $this->getJson('/api/public/shops/'.$business->id.'/products')->assertNotFound();
        }

        $this->getJson('/api/public/shops/'.$visible->id)->assertOk();

        $suspendedProduct = Product::factory()->create([
            'business_id' => $suspended->id,
            'is_published' => true,
            'is_draft' => false,
            'quantity' => 5,
        ]);
        $visibleProduct = Product::factory()->create([
            'business_id' => $visible->id,
            'is_published' => true,
            'is_draft' => false,
            'quantity' => 5,
        ]);

        $this->getJson('/api/public/shop/products/'.$suspendedProduct->id)->assertNotFound();
        $this->getJson('/api/public/shop/products/'.$visibleProduct->id)->assertOk();

        $listing = $this->getJson('/api/public/products')->assertOk();
        $ids = collect($listing->json('data'))->pluck('id')->all();

        $this->assertContains($visibleProduct->id, $ids);
        $this->assertNotContains($suspendedProduct->id, $ids);
    }

    public function test_public_shop_search_only_returns_active_published_shops(): void
    {
        $visible = Business::factory()->create([
            'status' => 'active',
            'is_published' => true,
            'business_name' => 'Visible Shop',
        ]);
        $hidden = Business::factory()->create([
            'status' => 'suspended',
            'is_published' => true,
            'business_name' => 'Hidden Suspended Shop',
        ]);

        $response = $this->getJson('/api/public/shops/search?q=Shop')->assertOk();
        $names = collect($response->json('data'))->pluck('business_name')->all();

        $this->assertContains($visible->business_name, $names);
        $this->assertNotContains($hidden->business_name, $names);
    }

    public function test_shared_marketplace_route_renders_public_open_graph_metadata(): void
    {
        $visible = Business::factory()->create([
            'status' => 'active',
            'is_published' => true,
            'business_name' => 'Kilimanjaro Wholesale',
            'business_category' => 'Wholesale',
            'district' => 'Ilala',
            'region' => 'Dar es Salaam',
            'payment_code' => 'TOP-SECRET-CODE',
        ]);

        $suspended = Business::factory()->create([
            'status' => 'suspended',
            'is_published' => true,
            'business_name' => 'Secret Suspended Shop',
        ]);

        $this->get('/marketplace/'.$visible->id)
            ->assertOk()
            ->assertSee('Kilimanjaro Wholesale — M-TAI', false)
            ->assertSee('Wholesale · Ilala · Dar es Salaam', false)
            ->assertDontSee('TOP-SECRET-CODE');

        $this->get('/marketplace/'.$suspended->id)
            ->assertOk()
            ->assertSee('Shop Unavailable — M-TAI', false)
            ->assertDontSee('Secret Suspended Shop');
    }

    public function test_store_products_include_out_of_stock_only_when_requested_for_create_order(): void
    {
        $shop = Business::factory()->create([
            'status' => 'active',
            'is_published' => true,
        ]);

        $inStock = Product::factory()->create([
            'business_id' => $shop->id,
            'is_published' => true,
            'is_draft' => false,
            'quantity' => 10,
            'name' => 'Rice 5kg',
        ]);
        $zeroStock = Product::factory()->create([
            'business_id' => $shop->id,
            'is_published' => true,
            'is_draft' => false,
            'quantity' => 0,
            'name' => 'Sugar 2kg',
        ]);
        $draft = Product::factory()->create([
            'business_id' => $shop->id,
            'is_published' => true,
            'is_draft' => true,
            'quantity' => 5,
            'name' => 'Hidden Draft',
        ]);

        $defaultIds = collect($this->getJson("/api/public/shops/{$shop->id}/products")->assertOk()->json('data'))
            ->pluck('id')->all();
        $this->assertContains($inStock->id, $defaultIds);
        $this->assertNotContains($zeroStock->id, $defaultIds);
        $this->assertNotContains($draft->id, $defaultIds);

        $createOrderRes = $this->getJson("/api/public/shops/{$shop->id}/products?include_out_of_stock=1&search=Sugar")
            ->assertOk();
        $createOrderIds = collect($createOrderRes->json('data'))->pluck('id')->all();
        $this->assertContains($zeroStock->id, $createOrderIds);
        $this->assertNotContains($draft->id, $createOrderIds);
        $createOrderRes->assertJsonStructure(['data', 'categories']);
    }
}
