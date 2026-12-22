<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PushSubscription;
use App\Models\User;
use App\Services\PushSender;
use Illuminate\Http\Request;

class PushNotificationController extends Controller
{
    public function subscribe(Request $request)
    {
        $validated = $request->validate([
            'token' => 'required|string',
            'platform' => 'required|in:ios,android,web',
            'device_name' => 'nullable|string|max:255',
        ]);

        // A device belongs to whoever signed in on it last.
        PushSubscription::where('endpoint', $validated['token'])
            ->where('user_id', '!=', $request->user()->id)
            ->delete();

        $subscription = PushSubscription::updateOrCreate(
            [
                'user_id' => $request->user()->id,
                'endpoint' => $validated['token'],
            ],
            [
                'platform' => $validated['platform'],
                'device_name' => $validated['device_name'] ?? null,
                'is_active' => true,
                'last_used_at' => now(),
            ]
        );

        return response()->json([
            'message' => 'Push subscription imesajiliwa.',
            'subscription' => $subscription,
        ], 201);
    }

    public function unsubscribe(Request $request)
    {
        $validated = $request->validate([
            'token' => 'required|string',
        ]);

        $deleted = PushSubscription::where('user_id', $request->user()->id)
            ->where('endpoint', $validated['token'])
            ->delete();

        if (! $deleted) {
            return response()->json(['message' => 'Push subscription haipatikani.'], 404);
        }

        return response()->json(['message' => 'Push subscription imeondolewa.']);
    }

    public function testPush(Request $request)
    {
        $sent = self::sendNotification(
            $request->user(),
            'Taarifa ya Majaribio',
            __('This is a test notification from M-TAI.'),
            ['type' => 'test']
        );

        if (! $sent) {
            return response()->json(['message' => 'Hauna kifaa kilichosajiliwa au taarifa imeshindikana kutumwa.'], 422);
        }

        return response()->json(['message' => __('Test notification sent.')]);
    }

    public static function sendNotification(User $user, string $title, string $body, array $data = [])
    {
        return app(PushSender::class)->send($user, $title, $body, $data);
    }
}
