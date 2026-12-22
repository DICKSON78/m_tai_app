<?php

namespace Tests\Feature;

use App\Mail\OtpCodeMail;
use App\Models\User;
use Firebase\JWT\JWT;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class EmailOtpTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['otp.enabled' => true]);
        Mail::fake();
    }

    private function lastCode(): string
    {
        $code = null;
        Mail::assertSent(OtpCodeMail::class, function (OtpCodeMail $m) use (&$code) {
            $code = $m->code;
            return true;
        });

        return $code;
    }

    private function user(array $attrs = []): User
    {
        return User::factory()->create(array_merge([
            'email' => 'owner@example.com',
            'password' => Hash::make('secret123'),
            'role' => 'business_owner',
            'is_active' => true,
        ], $attrs));
    }

    private function login(string $device = 'phone-1', array $extra = [])
    {
        return $this->postJson('/api/login', array_merge(['login' => 'owner@example.com', 'password' => 'secret123', 'device_id' => $device], $extra));
    }

    public function test_otp_is_off_when_mail_is_not_really_sent(): void
    {
        config(['otp.enabled' => null, 'mail.default' => 'log']);
        $this->user(['email_verified_at' => null]);

        $this->login()->assertOk()->assertJsonStructure(['token']);
    }

    public function test_new_device_needs_a_code_then_is_trusted(): void
    {
        $user = $this->user();

        $res = $this->login()->assertOk()
            ->assertJson(['otp_required' => true, 'purpose' => 'login'])
            ->assertJsonMissing(['token']);
        $this->assertStringContainsString('***', $res->json('email'));

        $this->postJson('/api/auth/otp/verify', ['challenge' => $res->json('challenge'), 'code' => $this->lastCode()])
            ->assertOk()->assertJsonStructure(['user', 'token']);

        // Same device: straight in. Another device: code again.
        $this->login()->assertOk()->assertJsonStructure(['token']);
        $this->login('laptop-2')->assertJson(['otp_required' => true]);
        $this->assertDatabaseHas('trusted_devices', ['user_id' => $user->id]);
    }

    public function test_unverified_email_is_confirmed_by_the_code(): void
    {
        $user = $this->user(['email_verified_at' => null]);

        $res = $this->login()->assertJson(['otp_required' => true, 'purpose' => 'verify']);
        $this->postJson('/api/auth/otp/verify', ['challenge' => $res->json('challenge'), 'code' => $this->lastCode()])->assertOk();

        $this->assertNotNull($user->fresh()->email_verified_at);
    }

    public function test_wrong_codes_are_limited(): void
    {
        $this->user();
        $challenge = $this->login()->json('challenge');
        $good = $this->lastCode();
        $bad = $good === '000000' ? '111111' : '000000';

        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/auth/otp/verify', ['challenge' => $challenge, 'code' => $bad])->assertStatus(422);
        }
        // Even the right code no longer works after 5 misses.
        $this->postJson('/api/auth/otp/verify', ['challenge' => $challenge, 'code' => $good])->assertStatus(422);
    }

    public function test_a_code_works_only_once(): void
    {
        $this->user();
        $challenge = $this->login()->json('challenge');
        $code = $this->lastCode();

        $this->postJson('/api/auth/otp/verify', ['challenge' => $challenge, 'code' => $code])->assertOk();
        $this->postJson('/api/auth/otp/verify', ['challenge' => $challenge, 'code' => $code])->assertStatus(422);
    }

    public function test_resend_has_a_cooldown(): void
    {
        $this->user();
        $challenge = $this->login()->json('challenge');

        $this->postJson('/api/auth/otp/resend', ['challenge' => $challenge])->assertStatus(422);
        $this->travel(61)->seconds();
        $this->postJson('/api/auth/otp/resend', ['challenge' => $challenge])->assertOk();
        Mail::assertSent(OtpCodeMail::class, 2);
    }

    public function test_employees_are_not_asked_for_codes(): void
    {
        $this->user(['role' => 'employee', 'email_verified_at' => null]);

        $this->login()->assertOk()->assertJsonStructure(['token']);
    }

    public function test_guest_device_always_needs_a_code(): void
    {
        $this->user();
        $challenge = $this->login('shop-pc', ['guest_device' => true])->assertJson(['otp_required' => true])->json('challenge');
        $this->postJson('/api/auth/otp/verify', ['challenge' => $challenge, 'code' => $this->lastCode()])
            ->assertOk()->assertJson(['guest_device' => true]);

        $this->login('shop-pc', ['guest_device' => true])->assertJson(['otp_required' => true]);
    }

    public function test_registration_confirms_the_email_with_a_code(): void
    {
        $res = $this->postJson('/api/register/customer', [
            'name' => 'Neema', 'email' => 'neema@example.com', 'phone' => '0712345678',
            'password' => 'secret123', 'password_confirmation' => 'secret123', 'device_id' => 'phone-9',
        ])->assertCreated()->assertJson(['otp_required' => true, 'purpose' => 'verify'])->assertJsonMissing(['token']);

        $this->postJson('/api/auth/otp/verify', ['challenge' => $res->json('challenge'), 'code' => $this->lastCode()])
            ->assertOk()->assertJsonStructure(['token']);
        $this->assertNotNull(User::where('email', 'neema@example.com')->value('email_verified_at'));
    }

    public function test_password_reset_with_emailed_code(): void
    {
        $user = $this->user();
        $user->createToken('old-session');

        $res = $this->postJson('/api/forgot-password', ['email' => 'owner@example.com'])->assertOk();
        $this->assertArrayNotHasKey('token', $res->json());
        $this->assertArrayNotHasKey('code', $res->json());

        $this->postJson('/api/reset-password', ['email' => 'owner@example.com', 'code' => '999999x', 'password' => 'newpass123', 'password_confirmation' => 'newpass123'])
            ->assertStatus(422);
        $this->postJson('/api/reset-password', ['email' => 'owner@example.com', 'code' => $this->lastCode(), 'password' => 'newpass123', 'password_confirmation' => 'newpass123'])
            ->assertOk();

        $this->assertTrue(Hash::check('newpass123', $user->fresh()->password));
        $this->assertSame(0, $user->tokens()->count());
    }

    public function test_forgot_password_gives_the_same_answer_for_unknown_emails(): void
    {
        $this->postJson('/api/forgot-password', ['email' => 'nobody@example.com'])->assertOk();
        Mail::assertNothingSent();
    }

    public function test_seller_can_sign_up_with_google_without_password_or_code(): void
    {
        Cache::flush();
        $key = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
        openssl_pkey_export($key, $private);
        openssl_x509_export(openssl_csr_sign(openssl_csr_new(['commonName' => 'g'], $key), null, $key, 1), $cert);
        Http::fake(['www.googleapis.com/*' => Http::response(['k1' => $cert])]);
        config(['services.firebase.project_id' => 'p1']);
        $token = JWT::encode([
            'iss' => 'https://securetoken.google.com/p1', 'aud' => 'p1', 'sub' => 'g-77',
            'email' => 'shop@example.com', 'name' => 'Shop Owner', 'picture' => 'https://lh3.googleusercontent.com/a/x',
            'iat' => time(), 'exp' => time() + 600,
        ], $private, 'RS256', 'k1');

        $this->postJson('/api/register/seller', [
            'google_id_token' => $token, 'email' => 'ignored@example.com', 'phone' => '0754000111',
            'business_name' => 'Duka', 'business_type' => 'retail', 'business_category' => 'grocery',
            'region' => 'Dar es Salaam', 'district' => 'Ilala',
        ])->assertCreated()->assertJsonStructure(['token']);

        $user = User::where('email', 'shop@example.com')->firstOrFail();
        $this->assertSame('g-77', $user->google_id);
        $this->assertSame('business_owner', $user->role);
        $this->assertNotNull($user->email_verified_at);
        Mail::assertNothingSent();
    }
}
