<?php

namespace Tests\Feature;

use App\Models\PushSubscription;
use App\Models\User;
use App\Models\UserNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class PushAlertsTest extends TestCase
{
    use RefreshDatabase;

    private function fakeServiceAccount(?\GuzzleHttp\Promise\PromiseInterface $fcm = null): void
    {
        $key = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
        openssl_pkey_export($key, $pem);
        config(['services.firebase.credentials' => json_encode([
            'project_id' => 'mtai-test', 'client_email' => 'push@mtai-test.iam.gserviceaccount.com', 'private_key' => $pem,
        ])]);
        Http::fake([
            'oauth2.googleapis.com/*' => Http::response(['access_token' => 'tok', 'expires_in' => 3600]),
            'fcm.googleapis.com/*' => $fcm ?? Http::response(['name' => 'projects/mtai-test/messages/1']),
        ]);
        $this->withoutDefer();
    }

    private function device(User $user, string $token = 'fcm-device-token-1'): PushSubscription
    {
        return PushSubscription::create(['user_id' => $user->id, 'endpoint' => $token, 'platform' => 'android', 'is_active' => true]);
    }

    public function test_an_inbox_notification_rings_the_phone_on_the_loud_channel(): void
    {
        $this->fakeServiceAccount();
        $user = User::factory()->create();
        $this->device($user);

        UserNotification::create(['user_id' => $user->id, 'title' => 'Order confirmed', 'message' => 'Your order is on its way', 'type' => 'order_update', 'link' => '/(customer)/orders']);

        Http::assertSent(function ($request) {
            if (! str_contains($request->url(), 'fcm.googleapis.com/v1/projects/mtai-test/messages:send')) {
                return false;
            }
            $m = $request['message'];

            return $m['token'] === 'fcm-device-token-1'
                && $m['notification']['title'] === 'Order confirmed'
                && $m['android']['priority'] === 'HIGH'
                && $m['android']['notification']['channel_id'] === 'mtai-alerts'
                && $m['android']['notification']['sound'] === 'default'
                && $m['data']['link'] === '/(customer)/orders';
        });
    }

    public function test_the_same_alert_is_sent_once_when_pushed_and_saved(): void
    {
        $this->fakeServiceAccount();
        $user = User::factory()->create();
        $this->device($user);

        \App\Http\Controllers\Api\PushNotificationController::sendNotification($user, 'Mzigo mpya', 'A → B', ['type' => 'delivery_update']);
        UserNotification::create(['user_id' => $user->id, 'title' => 'Mzigo mpya', 'message' => 'A → B', 'type' => 'delivery_update']);

        Http::assertSentCount(2); // one auth exchange + one message
    }

    public function test_a_dead_token_is_switched_off(): void
    {
        $this->fakeServiceAccount(Http::response(['error' => ['status' => 'NOT_FOUND']], 404));
        $user = User::factory()->create();
        $sub = $this->device($user);

        \App\Http\Controllers\Api\PushNotificationController::sendNotification($user, 'Hi', 'There');

        $this->assertFalse($sub->fresh()->is_active);
    }

    public function test_a_device_follows_the_last_person_who_signed_in_on_it(): void
    {
        $first = User::factory()->create();
        $second = User::factory()->create();
        $this->device($first, 'shared-phone');

        $this->actingAs($second)->postJson('/api/push/subscribe', ['token' => 'shared-phone', 'platform' => 'android'])->assertCreated();

        $this->assertSame([$second->id], PushSubscription::where('endpoint', 'shared-phone')->pluck('user_id')->all());
    }

    public function test_nothing_is_sent_without_firebase_credentials(): void
    {
        config(['services.firebase.credentials' => null]);
        Http::fake();
        $this->withoutDefer();
        $user = User::factory()->create();
        $this->device($user);

        UserNotification::create(['user_id' => $user->id, 'title' => 'x', 'message' => 'y']);

        Http::assertNothingSent();
    }
}
