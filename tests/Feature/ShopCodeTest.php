<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ShopCodeTest extends TestCase
{
    use RefreshDatabase;

    private function shop(array $attrs = []): Business
    {
        $owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);

        return Business::factory()->create(array_merge([
            'user_id' => $owner->id,
            'status' => 'active',
            'is_published' => true,
        ], $attrs));
    }

    public function test_new_codes_are_three_letters_and_six_digits_and_unique(): void
    {
        $codes = collect(range(1, 50))->map(fn () => Business::generateBusinessCode());
        $codes->each(fn ($c) => $this->assertMatchesRegularExpression('/^[A-HJ-NP-Z]{3}\d{6}$/', $c));
        $this->assertSame(50, $codes->unique()->count());
    }

    public function test_shop_opens_by_code_case_insensitively_and_by_legacy_code(): void
    {
        $shop = $this->shop(['business_code' => 'TDX209837', 'legacy_business_code' => 'Ilala-00001']);

        $this->getJson('/api/public/shops/code/tdx209837')->assertOk()->assertJsonPath('data.id', $shop->id);
        $this->getJson('/api/public/shops/code/Ilala-00001')->assertOk()->assertJsonPath('data.code', 'TDX209837');
        $this->getJson('/api/public/shops/code/ZZZ000000')->assertNotFound();
    }

    public function test_unpublished_shop_is_not_returned_by_code(): void
    {
        $this->shop(['business_code' => 'KMR504112', 'is_published' => false]);
        $this->getJson('/api/public/shops/code/KMR504112')->assertNotFound();
    }

    public function test_qr_link_redirects_to_the_shop_page(): void
    {
        $shop = $this->shop(['business_code' => 'TDX209837']);
        $this->get('/shop/TDX209837')->assertRedirect("/marketplace/{$shop->id}");
        $this->get('/shop/NOPE00000')->assertRedirect('/marketplace');
    }

    public function test_search_finds_shop_by_new_and_legacy_code(): void
    {
        $shop = $this->shop(['business_code' => 'TDX209837', 'legacy_business_code' => 'Ilala-00001']);
        $this->getJson('/api/public/shops/search?q=TDX209837')->assertOk()->assertJsonPath('data.0.id', $shop->id);
        $this->getJson('/api/public/shops/search?q=Ilala-00001')->assertOk()->assertJsonPath('data.0.id', $shop->id);
    }
}
