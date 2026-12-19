<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class LocaleTest extends TestCase
{
    use RefreshDatabase;

    private function addToCart(User $user, array $headers = [])
    {
        $business = Business::factory()->create(['status' => 'active']);
        $product = Product::factory()->create([
            'business_id' => $business->id,
            'is_published' => true,
            'quantity' => 10,
            'selling_price' => 5000,
        ]);

        return $this->actingAs($user)->withHeaders($headers)
            ->postJson('/api/cart', ['product_id' => $product->id, 'quantity' => 1]);
    }

    public function test_english_is_the_default_even_with_a_browser_accept_language(): void
    {
        $user = User::factory()->create(['role' => 'customer', 'is_active' => true]);

        $this->addToCart($user, ['Accept-Language' => 'en-US,sw;q=0.8'])
            ->assertJsonFragment(['message' => 'Added to cart.'])
            ->assertHeader('Content-Language', 'en');
    }

    public function test_x_locale_header_switches_to_swahili(): void
    {
        $user = User::factory()->create(['role' => 'customer', 'is_active' => true]);

        $this->addToCart($user, ['X-Locale' => 'sw'])
            ->assertJsonFragment(['message' => 'Imeongezwa kwenye kikapu.'])
            ->assertHeader('Content-Language', 'sw');
    }

    public function test_saved_user_preference_is_used_and_header_overrides_it(): void
    {
        $user = User::factory()->create(['role' => 'customer', 'is_active' => true]);

        $this->actingAs($user)->postJson('/api/language/switch', ['locale' => 'sw'])->assertOk();
        $this->assertSame('sw', $user->fresh()->locale);

        $this->addToCart($user->fresh())->assertJsonFragment(['message' => 'Imeongezwa kwenye kikapu.']);
        $this->addToCart($user->fresh(), ['X-Locale' => 'en'])->assertJsonFragment(['message' => 'Added to cart.']);
    }

    public function test_unknown_locale_falls_back_to_english(): void
    {
        $user = User::factory()->create(['role' => 'customer', 'is_active' => true]);

        $this->addToCart($user, ['X-Locale' => 'fr'])->assertJsonFragment(['message' => 'Added to cart.']);
    }
}
