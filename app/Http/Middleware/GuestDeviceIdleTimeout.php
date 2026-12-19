<?php

namespace App\Http\Middleware;

use App\Http\Controllers\Api\AuthApiController;
use Closure;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Response;

/** Req §4: a Guest Device session ends after 10 minutes without activity (server-enforced). */
class GuestDeviceIdleTimeout
{
    public function handle(Request $request, Closure $next): Response
    {
        $bearer = $request->bearerToken();
        if (! $bearer) {
            return $next($request);
        }

        $token = PersonalAccessToken::findToken($bearer);
        if ($token && $token->is_guest_device) {
            $last = $token->last_activity_at ? \Illuminate\Support\Carbon::parse($token->last_activity_at) : $token->created_at;
            if ($last && $last->lt(now()->subMinutes(AuthApiController::GUEST_IDLE_MINUTES))) {
                $token->delete();

                return response()->json([
                    'message' => __('You were signed out after 10 minutes of inactivity on this shared device.'),
                    'reason' => 'guest_idle_timeout',
                ], 401);
            }
            if (! $token->last_activity_at || \Illuminate\Support\Carbon::parse($token->last_activity_at)->lt(now()->subSeconds(20))) {
                $token->forceFill(['last_activity_at' => now()])->saveQuietly();
            }
        }

        return $next($request);
    }
}
