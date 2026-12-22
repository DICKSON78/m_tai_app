<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\Customer;
use App\Models\Order;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ReceiptDesignTest extends TestCase
{
    use RefreshDatabase;

    public function test_receipt_html_is_the_black_and_white_pos_slip(): void
    {
        $owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $business = Business::factory()->create(['user_id' => $owner->id]);
        $customerUser = User::factory()->create(['role' => 'customer', 'is_active' => true]);
        $customer = Customer::create(['business_id' => $business->id, 'user_id' => $customerUser->id, 'full_name' => 'Buyer', 'phone' => '0711000009', 'customer_code' => 'C-9']);
        $order = Order::create([
            'business_id' => $business->id, 'customer_id' => $customer->id, 'transaction_code' => Order::generateTransactionCode(),
            'subtotal' => 1000, 'discount' => 0, 'tax' => 0, 'total' => 1000, 'status' => 'pending', 'payment_status' => 'unpaid',
        ]);

        foreach (["/api/orders/{$order->id}/receipt/print", "/api/orders/{$order->id}/receipt"] as $url) {
            $res = $this->actingAs($customerUser, 'sanctum')->get($url)->assertOk();
            $html = str_contains($url, 'print') ? $res->getContent() : $res->json('html');
            $this->assertStringContainsString('SALES RECEIPT', $html);
            $this->assertStringContainsString($order->transaction_code, $html);
            foreach (['#00D4AA', '#065f46', '#1e293b', 'linear-gradient'] as $colour) {
                $this->assertStringNotContainsStringIgnoringCase($colour, $html);
            }
        }

        $this->actingAs($customerUser, 'sanctum')->get("/api/orders/{$order->id}/receipt/pdf")->assertOk();
    }
}
