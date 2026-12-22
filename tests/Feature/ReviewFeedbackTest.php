<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ReviewFeedbackTest extends TestCase
{
    use RefreshDatabase;

    private Product $product;

    protected function setUp(): void
    {
        parent::setUp();
        $owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $business = Business::factory()->create(['user_id' => $owner->id]);
        $this->product = Product::factory()->create([
            'business_id' => $business->id, 'quantity' => 5, 'is_published' => true, 'is_draft' => false,
        ]);
    }

    private function customer(): User
    {
        return User::factory()->create(['role' => 'customer', 'is_active' => true]);
    }

    public function test_customer_rates_with_picked_feedback_and_can_change_it(): void
    {
        $amina = $this->customer();
        $url = "/api/products/{$this->product->id}/reviews";

        $this->actingAs($amina, 'sanctum')->postJson($url, ['rating' => 5, 'tags' => ['good_quality', 'fresh']])
            ->assertCreated()->assertJsonPath('review.tags', ['good_quality', 'fresh']);

        // Rating again updates the same review instead of failing.
        $this->actingAs($amina, 'sanctum')->postJson($url, ['rating' => 4, 'tags' => ['value_for_money']])
            ->assertOk()->assertJsonPath('review.rating', 4);
        $this->assertSame(1, $this->product->reviews()->count());

        $this->actingAs($this->customer(), 'sanctum')->postJson($url, ['rating' => 2])->assertCreated();

        $this->actingAs($amina, 'sanctum')->getJson($url)
            ->assertOk()
            ->assertJsonPath('average_rating', 3)
            ->assertJsonPath('total_reviews', 2)
            ->assertJsonPath('tag_counts.value_for_money', 1)
            ->assertJsonPath('breakdown.4', 1)
            ->assertJsonPath('breakdown.2', 1)
            ->assertJsonPath('my_review.rating', 4);
    }

    public function test_feedback_must_be_from_the_list(): void
    {
        $this->actingAs($this->customer(), 'sanctum')
            ->postJson("/api/products/{$this->product->id}/reviews", ['rating' => 3, 'tags' => ['made up words']])
            ->assertUnprocessable()->assertJsonValidationErrors('tags.0');
    }

    public function test_shop_products_carry_their_star_rating(): void
    {
        $url = "/api/products/{$this->product->id}/reviews";
        $this->actingAs($this->customer(), 'sanctum')->postJson($url, ['rating' => 5])->assertCreated();
        $viewer = $this->customer();
        $this->actingAs($viewer, 'sanctum')->postJson($url, ['rating' => 4])->assertCreated();

        $list = $this->actingAs($viewer, 'sanctum')->getJson("/api/shops/{$this->product->business_id}/products")->assertOk();
        $row = collect($list->json('data'))->firstWhere('id', $this->product->id);
        $this->assertEquals(4.5, $row['rating']);
        $this->assertSame(2, $row['rating_count']);

        $this->actingAs($viewer, 'sanctum')->getJson("/api/shop/products/{$this->product->id}")
            ->assertOk()->assertJsonPath('data.rating_count', 2);
    }
}
