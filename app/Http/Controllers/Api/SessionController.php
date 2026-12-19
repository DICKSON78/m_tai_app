<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use Illuminate\Http\Request;

/** Req §4: see and remotely revoke your signed-in devices. */
class SessionController extends Controller
{
    public function index(Request $request)
    {
        $user = $request->user();
        $currentId = $user->currentAccessToken()?->id;

        $rows = $user->tokens()->orderByDesc('last_used_at')->orderByDesc('id')->get()->map(fn ($t) => [
            'id' => $t->id,
            'device' => $t->device_label ?: __('Earlier sign-in'),
            'guest_device' => (bool) $t->is_guest_device,
            'ip_address' => $t->ip_address,
            'created_at' => $t->created_at,
            'last_used_at' => $t->last_used_at ?? $t->last_activity_at,
            'expires_at' => $t->expires_at,
            'current' => $t->id === $currentId,
        ]);

        return response()->json(['data' => $rows]);
    }

    public function destroy(Request $request, int $session)
    {
        $token = $request->user()->tokens()->whereKey($session)->firstOrFail();
        $token->delete();
        AuditLog::log('session_revoked', $request->user(), null, ['token_id' => $session]);

        return response()->json(['message' => __('Device signed out.')]);
    }

    /** Sign out everywhere except this device. */
    public function destroyOthers(Request $request)
    {
        $user = $request->user();
        $currentId = $user->currentAccessToken()?->id;
        $count = $user->tokens()->when($currentId, fn ($q) => $q->whereKeyNot($currentId))->delete();
        AuditLog::log('sessions_revoked', $user, null, ['count' => $count]);

        return response()->json(['message' => __('Signed out of :count other device(s).', ['count' => $count]), 'count' => $count]);
    }
}
