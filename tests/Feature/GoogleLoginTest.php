<?php

namespace Tests\Feature;

use App\Models\User;
use Firebase\JWT\JWT;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class GoogleLoginTest extends TestCase
{
    use RefreshDatabase;

    private string $privateKey = '';

    protected function setUp(): void
    {
        parent::setUp();
        Cache::flush();
        config(['services.firebase.project_id' => 'mtai-test', 'services.google.client_id' => 'web-client.apps.googleusercontent.com,android-client.apps.googleusercontent.com']);

        $key = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
        openssl_pkey_export($key, $this->privateKey);
        $csr = openssl_csr_new(['commonName' => 'securetoken'], $key);
        openssl_x509_export(openssl_csr_sign($csr, null, $key, 1), $cert);

        Http::fake(['www.googleapis.com/*' => Http::response(['kid-1' => $cert])]);
    }

    private function token(array $overrides = []): string
    {
        $claims = array_merge([
            'iss' => 'https://securetoken.google.com/mtai-test',
            'aud' => 'mtai-test',
            'sub' => 'google-uid-1',
            'email' => 'new.google.user@example.com',
            'name' => 'Google User',
            'iat' => time(),
            'exp' => time() + 3600,
        ], $overrides);

        return JWT::encode($claims, $this->privateKey, 'RS256', 'kid-1');
    }

    public function test_valid_token_creates_customer_and_returns_token(): void
    {
        $this->postJson('/api/auth/google', ['id_token' => $this->token()])
            ->assertOk()
            ->assertJsonStructure(['user', 'token']);

        $this->assertDatabaseHas('users', ['email' => 'new.google.user@example.com', 'google_id' => 'google-uid-1', 'role' => 'customer']);
    }

    public function test_existing_email_account_is_linked(): void
    {
        $user = User::factory()->create(['email' => 'new.google.user@example.com', 'role' => 'owner']);

        $this->postJson('/api/auth/google', ['id_token' => $this->token()])->assertOk();

        $this->assertSame('google-uid-1', $user->fresh()->google_id);
        $this->assertSame('owner', $user->fresh()->role);
    }

    public function test_token_for_another_project_is_rejected(): void
    {
        $this->postJson('/api/auth/google', ['id_token' => $this->token(['aud' => 'other', 'iss' => 'https://securetoken.google.com/other'])])
            ->assertStatus(422);
    }

    public function test_expired_token_is_rejected(): void
    {
        $this->postJson('/api/auth/google', ['id_token' => $this->token(['iat' => time() - 7200, 'exp' => time() - 3600])])
            ->assertStatus(422);
    }

    private function googleToken(array $overrides = []): string
    {
        return $this->token(array_merge([
            'iss' => 'https://accounts.google.com',
            'aud' => 'web-client.apps.googleusercontent.com',
            'email_verified' => true,
        ], $overrides));
    }

    public function test_direct_google_token_signs_in_without_firebase(): void
    {
        $this->postJson('/api/auth/google', ['id_token' => $this->googleToken(['nonce' => 'n-123']), 'nonce' => 'n-123'])
            ->assertOk()->assertJsonStructure(['user', 'token']);

        $this->assertDatabaseHas('users', ['email' => 'new.google.user@example.com', 'google_id' => 'google-uid-1']);
    }

    public function test_direct_google_token_for_another_client_is_rejected(): void
    {
        $this->postJson('/api/auth/google', ['id_token' => $this->googleToken(['aud' => 'someone-else.apps.googleusercontent.com'])])
            ->assertStatus(422);
    }

    public function test_direct_google_token_with_wrong_nonce_is_rejected(): void
    {
        $this->postJson('/api/auth/google', ['id_token' => $this->googleToken(['nonce' => 'a']), 'nonce' => 'b'])
            ->assertStatus(422);
    }

    public function test_unverified_google_email_is_rejected(): void
    {
        $this->postJson('/api/auth/google', ['id_token' => $this->googleToken(['email_verified' => false])])
            ->assertStatus(422);
        $this->assertDatabaseMissing('users', ['email' => 'new.google.user@example.com']);
    }

    public function test_callback_page_is_served(): void
    {
        $this->get('/auth/google/callback')->assertOk()->assertSee('mtai-google-signin', false);
    }
}
