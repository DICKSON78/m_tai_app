<?php

namespace Tests\Feature;

use App\Models\AssistedSession;
use App\Models\AuditLog;
use App\Models\Business;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Du4Me assisted purchasing (Req §5–6). */
class AssistedSessionTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private User $retailer;

    private Business $shop;

    private Product $rice;

    protected function setUp(): void
    {
        parent::setUp();
        $this->owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true, 'name' => 'Wholesale Owner']);
        $this->shop = Business::factory()->create(['user_id' => $this->owner->id, 'status' => 'active', 'is_published' => true]);
        $this->rice = Product::factory()->create([
            'business_id' => $this->shop->id, 'name' => 'Rice 25kg', 'is_published' => true, 'is_draft' => false,
            'selling_price' => 70000, 'quantity' => 50,
        ]);
        $this->retailer = User::factory()->create([
            'role' => 'customer', 'is_active' => true, 'name' => 'Juma Mwanza', 'region' => 'Mwanza',
            'user_code' => 'CTVK-000777', 'phone' => '0755000111', 'email' => 'juma@example.com',
        ]);
    }

    private function request(): array
    {
        return $this->actingAs($this->owner)->postJson('/api/assisted-sessions', [
            'business_id' => $this->shop->id, 'code' => 'ctvk-000777',
        ])->assertCreated()->json('data');
    }

    private function codeFor(int $id): string
    {
        return collect($this->actingAs($this->retailer)->getJson('/api/assisted-sessions/incoming')->json('data'))
            ->firstWhere('id', $id)['code'];
    }

    public function test_lookup_shows_only_masked_details(): void
    {
        $res = $this->actingAs($this->owner)->postJson('/api/assisted-sessions/lookup', [
            'business_id' => $this->shop->id, 'code' => 'CTVK-000777',
        ])->assertOk();

        $this->assertSame('J*** M***', $res->json('data.name'));
        $this->assertSame('Mwanza', $res->json('data.city'));
        $body = $res->getContent();
        $this->assertStringNotContainsString('0755000111', $body);
        $this->assertStringNotContainsString('juma@example.com', $body);
    }

    public function test_only_staff_of_the_selling_shop_may_start_du4me(): void
    {
        $stranger = User::factory()->create(['role' => 'customer', 'is_active' => true]);
        $this->actingAs($stranger)->postJson('/api/assisted-sessions', [
            'business_id' => $this->shop->id, 'code' => 'CTVK-000777',
        ])->assertForbidden();
    }

    public function test_full_flow_code_authorization_draft_confirm_and_close(): void
    {
        $session = $this->request();
        $this->assertSame('REQUESTED', $session['status']);
        $this->assertArrayNotHasKey('code', $session); // the assistant never receives the code
        $this->assertDatabaseHas('user_notifications', ['user_id' => $this->retailer->id, 'type' => 'assisted_session']);

        // Cannot prepare an order before authorization.
        $this->actingAs($this->owner)->putJson("/api/assisted-sessions/{$session['id']}/draft", [
            'items' => [['product_id' => $this->rice->id, 'quantity' => 1]],
        ])->assertStatus(422);

        $code = $this->codeFor($session['id']);
        $this->assertMatchesRegularExpression('/^\d{6}$/', $code);

        $this->actingAs($this->owner)->postJson("/api/assisted-sessions/{$session['id']}/verify", ['code' => $code])
            ->assertOk()->assertJsonPath('data.status', 'AUTHORIZED');

        // Single use: the same code cannot be replayed.
        $this->actingAs($this->owner)->postJson("/api/assisted-sessions/{$session['id']}/verify", ['code' => $code])
            ->assertStatus(422);

        $this->actingAs($this->owner)->putJson("/api/assisted-sessions/{$session['id']}/draft", [
            'items' => [['product_id' => $this->rice->id, 'quantity' => 3]],
            'payment_method' => 'cash',
        ])->assertOk()->assertJsonPath('data.status', 'ORDER_DRAFT')->assertJsonPath('data.total', 210000);

        $this->actingAs($this->owner)->postJson("/api/assisted-sessions/{$session['id']}/submit")
            ->assertOk()->assertJsonPath('data.status', 'SUBMITTED');

        // The customer confirms; the order is placed in the customer's name.
        $res = $this->actingAs($this->retailer)->postJson("/api/assisted-sessions/{$session['id']}/confirm")
            ->assertCreated()->assertJsonPath('data.status', 'CLOSED');

        $order = Order::with('customer')->find($res->json('order.id'));
        $this->assertSame($this->owner->id, $order->placed_by);
        $this->assertSame($session['id'], $order->assisted_session_id);
        $this->assertSame($this->retailer->id, $order->customer->user_id);
        $this->assertEquals(210000, (float) $order->subtotal);

        // Closed: no more changes, and a second confirm cannot create a second order.
        $this->actingAs($this->owner)->putJson("/api/assisted-sessions/{$session['id']}/draft", [
            'items' => [['product_id' => $this->rice->id, 'quantity' => 1]],
        ])->assertStatus(422);
        $this->actingAs($this->retailer)->postJson("/api/assisted-sessions/{$session['id']}/confirm")->assertStatus(422);
        $this->assertSame(1, Order::count());

        $this->assertTrue(AuditLog::where('action', 'assisted_session_closed')->exists());
    }

    public function test_in_app_approval_and_send_back(): void
    {
        $session = $this->request();
        $this->actingAs($this->retailer)->postJson("/api/assisted-sessions/{$session['id']}/approve")
            ->assertOk()->assertJsonPath('data.status', 'AUTHORIZED');

        $this->actingAs($this->owner)->putJson("/api/assisted-sessions/{$session['id']}/draft", [
            'items' => [['product_id' => $this->rice->id, 'quantity' => 1]],
        ])->assertOk();
        $this->actingAs($this->owner)->postJson("/api/assisted-sessions/{$session['id']}/submit")->assertOk();

        $this->actingAs($this->retailer)->postJson("/api/assisted-sessions/{$session['id']}/send-back", ['note' => 'Make it 2'])
            ->assertOk()->assertJsonPath('data.status', 'ORDER_DRAFT');
        $this->actingAs($this->owner)->getJson("/api/assisted-sessions/{$session['id']}")
            ->assertJsonPath('data.customer_note', 'Make it 2');
    }

    public function test_code_expires_and_wrong_codes_lock_the_request(): void
    {
        $session = $this->request();
        $code = $this->codeFor($session['id']);
        $wrong = $code === '000000' ? '111111' : '000000';

        for ($i = 0; $i < AssistedSession::OTP_MAX_ATTEMPTS; $i++) {
            $this->actingAs($this->owner)->postJson("/api/assisted-sessions/{$session['id']}/verify", ['code' => $wrong])->assertStatus(422);
        }
        $this->actingAs($this->owner)->postJson("/api/assisted-sessions/{$session['id']}/verify", ['code' => $code])->assertStatus(422);
        $this->assertSame('REVOKED', AssistedSession::find($session['id'])->status);

        $second = $this->request();
        $code = $this->codeFor($second['id']);
        $this->travel(AssistedSession::OTP_MINUTES + 1)->minutes();
        $this->actingAs($this->owner)->postJson("/api/assisted-sessions/{$second['id']}/verify", ['code' => $code])->assertStatus(422);
        $this->assertSame('EXPIRED', AssistedSession::find($second['id'])->status);
    }

    public function test_workspace_is_this_store_only_and_never_exposes_customer_history(): void
    {
        $otherShop = Business::factory()->create(['status' => 'active', 'is_published' => true]);
        $foreign = Product::factory()->create(['business_id' => $otherShop->id, 'is_published' => true, 'is_draft' => false, 'selling_price' => 100]);

        $session = $this->request();
        $this->actingAs($this->retailer)->postJson("/api/assisted-sessions/{$session['id']}/approve")->assertOk();

        $this->actingAs($this->owner)->putJson("/api/assisted-sessions/{$session['id']}/draft", [
            'items' => [['product_id' => $foreign->id, 'quantity' => 1]],
        ])->assertStatus(422);

        $view = $this->actingAs($this->owner)->getJson("/api/assisted-sessions/{$session['id']}")->assertOk();
        $this->assertStringNotContainsString('0755000111', $view->getContent());
        $this->assertStringNotContainsString('juma@example.com', $view->getContent());
        $this->assertNull($view->json('data.code'));

        // Another user cannot see or act on the session at all.
        $stranger = User::factory()->create(['role' => 'customer', 'is_active' => true]);
        $this->actingAs($stranger)->getJson("/api/assisted-sessions/{$session['id']}")->assertNotFound();
        $this->actingAs($stranger)->postJson("/api/assisted-sessions/{$session['id']}/confirm")->assertNotFound();

        // The workspace closes after its time limit.
        $this->travel(AssistedSession::WORKSPACE_MINUTES + 1)->minutes();
        $this->actingAs($this->owner)->putJson("/api/assisted-sessions/{$session['id']}/draft", [
            'items' => [['product_id' => $this->rice->id, 'quantity' => 1]],
        ])->assertStatus(422);
        $this->assertSame('EXPIRED', AssistedSession::find($session['id'])->status);
    }

    public function test_shop_id_locates_the_shop_owner(): void
    {
        $retailOwner = User::factory()->create(['role' => 'business_owner', 'is_active' => true, 'name' => 'Asha Duka']);
        $retailShop = Business::factory()->create(['user_id' => $retailOwner->id, 'business_code' => 'SHOP-00042', 'region' => 'Dodoma']);

        $res = $this->actingAs($this->owner)->postJson('/api/assisted-sessions/lookup', [
            'business_id' => $this->shop->id, 'code' => 'SHOP-00042',
        ])->assertOk();
        $this->assertSame('shop', $res->json('data.kind'));
        $this->assertSame('A*** D***', $res->json('data.name'));
    }
}
