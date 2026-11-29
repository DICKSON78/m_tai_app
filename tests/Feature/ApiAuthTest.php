<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ApiAuthTest extends TestCase
{
    use RefreshDatabase;

    public function test_login_returns_token(): void
    {
        $user = User::factory()->create([
            'role' => 'customer',
            'password' => bcrypt('secret123'),
            'is_active' => true,
        ]);

        $response = $this->postJson('/api/login', [
            'login' => $user->email,
            'password' => 'secret123',
        ]);

        $response->assertOk()
            ->assertJsonStructure(['user', 'token'])
            ->assertJsonPath('user.email', $user->email);
    }

    public function test_login_rejects_wrong_password(): void
    {
        $user = User::factory()->create([
            'role' => 'customer',
            'password' => bcrypt('secret123'),
            'is_active' => true,
        ]);

        $response = $this->postJson('/api/login', [
            'login' => $user->email,
            'password' => 'wrongpassword',
        ]);

        $response->assertStatus(422);
    }

    public function test_register_customer_returns_user_and_token(): void
    {
        $response = $this->postJson('/api/register/customer', [
            'name' => 'Test Customer',
            'email' => 'customer@example.com',
            'phone' => '0712345678',
            'password' => 'secret123',
            'password_confirmation' => 'secret123',
        ]);

        $response->assertStatus(201)
            ->assertJsonStructure(['user' => ['id', 'name', 'email', 'role'], 'token'])
            ->assertJsonPath('user.role', 'customer')
            ->assertJsonPath('user.email', 'customer@example.com');

        $this->assertDatabaseHas('users', [
            'email' => 'customer@example.com',
            'role' => 'customer',
        ]);
    }

    public function test_register_customer_validates_required_fields(): void
    {
        $response = $this->postJson('/api/register/customer', []);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['name', 'email', 'phone', 'password']);
    }

    public function test_registration_canonicalises_tanzania_phone(): void
    {
        $response = $this->postJson('/api/register/customer', [
            'name' => 'Canonical Customer',
            'email' => 'canonical@example.com',
            'phone' => '+255 712 345 678',
            'password' => 'secret123',
            'password_confirmation' => 'secret123',
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('user.phone', '0712345678');

        $this->assertDatabaseHas('users', [
            'email' => 'canonical@example.com',
            'phone' => '0712345678',
            'role' => 'customer',
        ]);
    }

    public function test_login_accepts_international_phone_format(): void
    {
        $user = User::factory()->create([
            'role' => 'customer',
            'phone' => '0712345678',
            'password' => bcrypt('secret123'),
            'is_active' => true,
        ]);

        $this->postJson('/api/login', [
            'login' => '+255712345678',
            'password' => 'secret123',
        ])
            ->assertOk()
            ->assertJsonPath('user.id', $user->id);
    }

    public function test_login_still_accepts_user_code(): void
    {
        $user = User::factory()->create([
            'role' => 'customer',
            'user_code' => 'CTVK-000123',
            'password' => bcrypt('secret123'),
            'is_active' => true,
        ]);

        $this->postJson('/api/login', [
            'login' => $user->user_code,
            'password' => 'secret123',
        ])
            ->assertOk()
            ->assertJsonPath('user.id', $user->id);
    }

    public function test_login_finds_legacy_international_phone_record(): void
    {
        $user = User::factory()->create([
            'role' => 'customer',
            'phone' => '+255712345678',
            'password' => bcrypt('secret123'),
            'is_active' => true,
        ]);

        $this->postJson('/api/login', [
            'login' => '0712345678',
            'password' => 'secret123',
        ])
            ->assertOk()
            ->assertJsonPath('user.id', $user->id);
    }

    public function test_registration_rejects_equivalent_legacy_phone(): void
    {
        User::factory()->create([
            'phone' => '+255712345678',
        ]);

        $this->postJson('/api/register/customer', [
            'name' => 'Duplicate Phone',
            'email' => 'duplicate-phone@example.com',
            'phone' => '0712345678',
            'password' => 'secret123',
            'password_confirmation' => 'secret123',
        ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['phone']);
    }
}
