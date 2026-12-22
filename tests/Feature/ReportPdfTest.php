<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\Category;
use App\Models\Expense;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ReportPdfTest extends TestCase
{
    use RefreshDatabase;

    public function test_owner_downloads_the_report_pdf_for_a_period(): void
    {
        $owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $business = Business::factory()->create(['user_id' => $owner->id]);
        $owner->update(['current_business_id' => $business->id]);
        $category = Category::create(['business_id' => $business->id, 'name' => 'General', 'slug' => 'general']);
        $product = Product::factory()->create(['business_id' => $business->id, 'category_id' => $category->id, 'name' => 'Mchele 5kg', 'buying_price' => 10000]);
        $order = Order::create([
            'business_id' => $business->id, 'transaction_code' => Order::generateTransactionCode(),
            'subtotal' => 30000, 'discount' => 0, 'tax' => 0, 'total' => 30000, 'status' => 'completed', 'payment_status' => 'paid',
        ]);
        OrderItem::create(['order_id' => $order->id, 'product_id' => $product->id, 'quantity' => 2, 'unit_price' => 15000, 'total_price' => 30000]);
        Expense::create(['business_id' => $business->id, 'category' => 'transport', 'amount' => 5000, 'type' => 'daily', 'date' => now()->toDateString(), 'recorded_by' => $owner->id]);

        $today = now()->toDateString();
        $url = "/api/owner/businesses/{$business->id}/reports/pdf?period=daily&date_from={$today}&date_to={$today}";
        $res = $this->actingAs($owner, 'sanctum')->get($url)->assertOk();
        $this->assertSame('application/pdf', $res->headers->get('content-type'));
        $this->assertStringStartsWith('%PDF', $res->getContent());

        $other = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        Business::factory()->create(['user_id' => $other->id]);
        $this->actingAs($other, 'sanctum')->get($url)->assertForbidden();
    }
}
