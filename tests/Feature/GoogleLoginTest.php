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
        config(['services.firebase.project_id' => 'mtai-test']);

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
}
