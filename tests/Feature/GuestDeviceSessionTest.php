<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

/** Req §3–4: Guest Device = own account on a shared device; idle timeout; remote revocation. */
class GuestDeviceSessionTest extends TestCase
{
    use RefreshDatabase;

    private function login(array $extra = []): string
    {
        return $this->postJson('/api/login', ['login' => 'guest@example.com', 'password' => 'secret-pass'] + $extra)
            ->assertOk()->json('token');
    }

    public function test_guest_device_session_times_out_and_can_be_revoked_remotely(): void
    {
        User::factory()->create(['email' => 'guest@example.com', 'password' => Hash::make('secret-pass'), 'role' => 'customer', 'is_active' => true]);

        $phone = $this->login(['device_name' => 'My phone']);
        $tablet = $this->postJson('/api/login', ['login' => 'guest@example.com', 'password' => 'secret-pass', 'guest_device' => true, 'device_name' => 'Shop tablet'])
            ->assertOk()->assertJsonPath('guest_device', true)->assertJsonPath('idle_timeout_minutes', 10)->json('token');

        // The guest token works while active and is listed as a guest device.
        $list = $this->withToken($phone)->getJson('/api/sessions')->assertOk()->json('data');
        $this->assertCount(2, $list);
        $guest = collect($list)->firstWhere('guest_device', true);
        $this->assertSame('Shop tablet', $guest['device']);
        $this->assertNotNull($guest['expires_at']);
        $this->app['auth']->forgetGuards();

        $this->travel(5)->minutes();
        $this->withToken($tablet)->getJson('/api/user')->assertOk();
        $this->app['auth']->forgetGuards();

        // 11 idle minutes → signed out server-side.
        $this->travel(11)->minutes();
        $this->withToken($tablet)->getJson('/api/user')->assertStatus(401)->assertJsonPath('reason', 'guest_idle_timeout');
        $this->app['auth']->forgetGuards();

        // Normal token is unaffected; it can revoke any other session remotely.
        $tablet2 = $this->login(['guest_device' => true]);
        $this->app['auth']->forgetGuards();
        $id = collect($this->withToken($phone)->getJson('/api/sessions')->json('data'))->firstWhere('guest_device', true)['id'];
        $this->withToken($phone)->deleteJson("/api/sessions/{$id}")->assertOk();
        $this->app['auth']->forgetGuards();
        $this->withToken($tablet2)->getJson('/api/user')->assertStatus(401);
        $this->app['auth']->forgetGuards();
        $this->withToken($phone)->getJson('/api/user')->assertOk();
    }
}
