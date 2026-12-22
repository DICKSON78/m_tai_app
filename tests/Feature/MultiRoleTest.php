<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** One account can be a customer, a business owner and a driver at the same time. */
class MultiRoleTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['otp.enabled' => false]);
    }

    private function customer(array $attrs = []): User
    {
        return User::factory()->create(array_merge([
            'email' => 'amina@example.com',
            'phone' => '+255712000111',
            'password' => Hash::make('secret123'),
            'role' => 'customer',
            'is_active' => true,
        ], $attrs));
    }

    private function shop(array $extra = []): array
    {
        return array_merge([
            'business_name' => "Amina's Business",
            'business_type' => 'sole_proprietor',
            'business_category' => 'Electronics',
            'region' => 'Arusha',
            'district' => 'Arusha Mjini',
        ], $extra);
    }

    public function test_customer_can_register_as_seller_with_the_same_email_and_password(): void
    {
        $user = $this->customer();

        $res = $this->postJson('/api/register/seller', $this->shop([
            'name' => 'Amina', 'email' => 'amina@example.com', 'phone' => '+255712000111',
            'password' => 'secret123', 'password_confirmation' => 'secret123',
        ]))->assertOk()->assertJsonPath('role_added', 'business_owner')->assertJsonStructure(['token']);

        $user->refresh();
        $this->assertSame('business_owner', $user->role);
        $this->assertEqualsCanonicalizing(['customer', 'business_owner'], $user->grantedRoles());
        $this->assertSame(1, $user->businesses()->count());
        $this->assertEqualsCanonicalizing(['customer', 'business_owner'], $res->json('user.available_roles'));
        $this->assertSame(1, User::where('email', 'amina@example.com')->count());
    }

    public function test_wrong_password_does_not_take_over_an_existing_account(): void
    {
        $user = $this->customer();

        $this->postJson('/api/register/transporter', [
            'name' => 'X', 'email' => 'amina@example.com', 'phone' => '+255799999999',
            'password' => 'not-hers', 'password_confirmation' => 'not-hers', 'vehicle_type' => 'motorcycle',
        ])->assertStatus(422)->assertJsonValidationErrors('email');

        $this->assertSame(['customer'], $user->fresh()->grantedRoles());
        $this->assertNull($user->fresh()->transporter);
    }

    public function test_signed_in_customer_becomes_driver_and_seller_and_switches(): void
    {
        $user = $this->customer();
        Sanctum::actingAs($user);

        $this->postJson('/api/account/roles/transporter', ['vehicle_type' => 'tuktuk', 'plate_number' => 'MC 1 ABC'])
            ->assertOk()->assertJsonPath('user.role', 'transporter');
        $this->getJson('/api/transporter/dashboard')->assertOk();

        $this->postJson('/api/account/roles/business_owner', $this->shop())
            ->assertOk()->assertJsonPath('user.role', 'business_owner');
        $this->assertEqualsCanonicalizing(['customer', 'transporter', 'business_owner'], $user->fresh()->grantedRoles());
        $this->assertSame('tuktuk', $user->fresh()->transporter->vehicle_type);

        $this->postJson('/api/account/switch-role', ['role' => 'customer'])->assertOk()->assertJsonPath('user.role', 'customer');
        $this->getJson('/api/customer/orders')->assertOk();
        $this->getJson('/api/transporter/dashboard')->assertForbidden();

        $this->postJson('/api/account/switch-role', ['role' => 'transporter'])->assertOk();
        $this->getJson('/api/transporter/dashboard')->assertOk();
    }

    public function test_cannot_switch_to_a_role_not_held(): void
    {
        Sanctum::actingAs($this->customer());

        $this->postJson('/api/account/switch-role', ['role' => 'business_owner'])->assertStatus(422);
        $this->postJson('/api/account/switch-role', ['role' => 'admin'])->assertStatus(422);
        $this->assertTrue($this->postJson('/api/account/roles/admin')->isClientError());
    }

    public function test_adding_a_role_needs_its_details(): void
    {
        Sanctum::actingAs($this->customer());

        $this->postJson('/api/account/roles/business_owner', [])->assertStatus(422)->assertJsonValidationErrors(['business_name', 'region']);
        $this->postJson('/api/account/roles/transporter', [])->assertStatus(422)->assertJsonValidationErrors('vehicle_type');
    }

    public function test_employees_and_admins_cannot_add_roles(): void
    {
        $emp = $this->customer(['role' => 'employee']);
        Sanctum::actingAs($emp);
        $this->postJson('/api/account/roles/transporter', ['vehicle_type' => 'car'])->assertForbidden();

        $this->postJson('/api/register/transporter', [
            'name' => 'E', 'email' => 'amina@example.com', 'phone' => '+255712000111',
            'password' => 'secret123', 'password_confirmation' => 'secret123', 'vehicle_type' => 'car',
        ])->assertStatus(422);
        $this->assertSame('employee', $emp->fresh()->role);
    }

    public function test_owner_can_also_register_as_customer(): void
    {
        $owner = $this->customer(['role' => 'business_owner']);

        $this->postJson('/api/register/customer', [
            'name' => 'Amina', 'email' => 'amina@example.com', 'phone' => '+255712000111',
            'password' => 'secret123', 'password_confirmation' => 'secret123',
        ])->assertOk()->assertJsonPath('user.role', 'customer');

        $this->assertEqualsCanonicalizing(['business_owner', 'customer'], $owner->fresh()->grantedRoles());
    }

    public function test_brand_new_registration_still_works(): void
    {
        $this->postJson('/api/register/transporter', [
            'name' => 'New', 'email' => 'new@example.com', 'phone' => '+255700000001',
            'password' => 'secret123', 'password_confirmation' => 'secret123', 'vehicle_type' => 'car',
        ])->assertCreated()->assertJsonPath('user.available_roles', ['transporter']);
    }
}
