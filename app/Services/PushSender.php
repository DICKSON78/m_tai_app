<?php

namespace App\Services;

use App\Models\PushSubscription;
use App\Models\User;
use Firebase\JWT\JWT;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Sends a phone notification to every device linked to an account.
 *
 * Android devices register their Firebase (FCM) token and are sent to FCM
 * directly with the service account in FIREBASE_CREDENTIALS. Expo push tokens
 * still go through Expo. Both target the app's loud "mtai-alerts" channel, so
 * the phone rings and shows a banner even when the app is closed.
 */
class PushSender
{
    public const CHANNEL = 'mtai-alerts';

    private const EXPO_URL = 'https://exp.host/--/api/v2/push/send';

    /** The same title and text to the same person within this many seconds is sent once. */
    private const DEDUPE_SECONDS = 60;

    public function send(User $user, string $title, string $body, array $data = []): bool
    {
        $subscriptions = PushSubscription::where('user_id', $user->id)->where('is_active', true)->get();
        if ($subscriptions->isEmpty()) {
            return false;
        }

        // Several code paths both push and save an inbox item for one event: ring once.
        if (! Cache::add('push:'.$user->id.':'.md5($title."\0".$body), 1, self::DEDUPE_SECONDS)) {
            return true;
        }

        $sent = false;
        $expo = $subscriptions->filter(fn (PushSubscription $s) => self::isExpoToken($s->endpoint));
        if ($expo->isNotEmpty()) {
            $sent = $this->sendExpo($expo->all(), $title, $body, $data) || $sent;
        }
        foreach ($subscriptions->reject(fn (PushSubscription $s) => self::isExpoToken($s->endpoint)) as $subscription) {
            $sent = $this->sendFcm($subscription, $title, $body, $data) || $sent;
        }

        return $sent;
    }

    public static function isExpoToken(string $token): bool
    {
        return str_starts_with($token, 'ExponentPushToken[') || str_starts_with($token, 'ExpoPushToken[');
    }

    public static function fcmConfigured(): bool
    {
        return self::credentials() !== null;
    }

    /** @param  PushSubscription[]  $subscriptions */
    private function sendExpo(array $subscriptions, string $title, string $body, array $data): bool
    {
        $messages = array_map(fn (PushSubscription $s) => [
            'to' => $s->endpoint,
            'title' => $title,
            'body' => $body,
            'data' => $data,
            'sound' => 'default',
            'badge' => 1,
            'priority' => 'high',
            'channelId' => self::CHANNEL,
        ], array_values($subscriptions));

        try {
            $response = Http::acceptJson()->timeout(10)->post(self::EXPO_URL, $messages);
            if ($response->successful()) {
                PushSubscription::whereIn('id', array_map(fn ($s) => $s->id, $subscriptions))->update(['last_used_at' => now()]);

                return true;
            }
            Log::warning('Expo push failed', ['response' => $response->json()]);
        } catch (\Throwable $e) {
            Log::warning('Expo push failed: '.$e->getMessage());
        }

        return false;
    }

    private function sendFcm(PushSubscription $subscription, string $title, string $body, array $data): bool
    {
        $credentials = self::credentials();
        $token = $credentials ? $this->fcmAccessToken($credentials) : null;
        if (! $token) {
            return false;
        }

        $message = [
            'token' => $subscription->endpoint,
            'notification' => ['title' => $title, 'body' => $body],
            // FCM data values must be strings.
            'data' => array_map(fn ($v) => is_scalar($v) ? (string) $v : json_encode($v), array_filter($data, fn ($v) => $v !== null)),
            'android' => [
                'priority' => 'HIGH',
                'notification' => [
                    'channel_id' => self::CHANNEL,
                    'sound' => 'default',
                    'default_vibrate_timings' => true,
                    'notification_priority' => 'PRIORITY_MAX',
                    'visibility' => 'PUBLIC',
                ],
            ],
            'apns' => ['payload' => ['aps' => ['sound' => 'default', 'badge' => 1]]],
        ];

        try {
            $response = Http::withToken($token)->acceptJson()->timeout(10)
                ->post("https://fcm.googleapis.com/v1/projects/{$credentials['project_id']}/messages:send", ['message' => $message]);

            if ($response->successful()) {
                $subscription->forceFill(['last_used_at' => now()])->save();

                return true;
            }

            $status = $response->json('error.status');
            if ($response->status() === 404 || $status === 'NOT_FOUND' || $status === 'UNREGISTERED') {
                // The app was uninstalled or the token rotated.
                $subscription->forceFill(['is_active' => false])->save();
            } elseif ($response->status() === 401) {
                Cache::forget('fcm:access-token');
            }
            Log::warning('FCM push failed', ['subscription' => $subscription->id, 'status' => $response->status(), 'error' => $status]);
        } catch (\Throwable $e) {
            Log::warning('FCM push failed: '.$e->getMessage());
        }

        return false;
    }

    /** OAuth token for FCM from the service account (signed JWT exchange), cached ~50 min. */
    private function fcmAccessToken(array $credentials): ?string
    {
        return Cache::get('fcm:access-token') ?? (function () use ($credentials) {
            try {
                $now = time();
                $assertion = JWT::encode([
                    'iss' => $credentials['client_email'],
                    'scope' => 'https://www.googleapis.com/auth/firebase.messaging',
                    'aud' => 'https://oauth2.googleapis.com/token',
                    'iat' => $now,
                    'exp' => $now + 3600,
                ], $credentials['private_key'], 'RS256');

                $response = Http::asForm()->timeout(10)->post('https://oauth2.googleapis.com/token', [
                    'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer',
                    'assertion' => $assertion,
                ]);
                $token = $response->json('access_token');
                if (! $token) {
                    Log::warning('FCM auth failed', ['status' => $response->status()]);

                    return null;
                }
                Cache::put('fcm:access-token', $token, now()->addMinutes(50));

                return $token;
            } catch (\Throwable $e) {
                Log::warning('FCM auth failed: '.$e->getMessage());

                return null;
            }
        })();
    }

    /** The Firebase service account: a JSON file path or the JSON itself in FIREBASE_CREDENTIALS. */
    private static function credentials(): ?array
    {
        $raw = config('services.firebase.credentials');
        if (! $raw) {
            return null;
        }
        $json = str_starts_with(ltrim($raw), '{') ? $raw : (is_readable($raw) ? file_get_contents($raw) : null);
        $creds = $json ? json_decode($json, true) : null;

        return is_array($creds) && ! empty($creds['client_email']) && ! empty($creds['private_key']) && ! empty($creds['project_id'])
            ? $creds
            : null;
    }
}
