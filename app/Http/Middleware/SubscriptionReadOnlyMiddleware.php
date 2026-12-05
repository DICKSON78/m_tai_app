<?php

namespace App\Http\Middleware;

use App\Models\Subscription;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class SubscriptionReadOnlyMiddleware
{
    public function handle(Request $request, Closure $next): Response
    {
        if (in_array($request->method(), ['GET', 'HEAD', 'OPTIONS'])) {
            return $next($request);
        }

        $user = $request->user();
        if (!$user || $user->role === 'admin') {
            return $next($request);
        }

        // Only enforce for business owners (default D-17).
        if ($user->role !== 'business_owner') {
            return $next($request);
        }

        $businessId = $user->current_business_id ?: $user->businesses()->value('id');
        if (!$businessId) {
            return $next($request);
        }

        $subscription = Subscription::where('business_id', $businessId)
            ->latest('end_date')
            ->latest('id')
            ->first();

        // Backward compatible: no subscription record => no lock.
        if (!$subscription) {
            return $next($request);
        }

        $status = strtolower((string) $subscription->status);
        if (in_array($status, ['suspended', 'cancelled'], true)) {
            return response()->json([
                'message' => 'Usajili wako umesimamishwa. Unaweza kuona taarifa tu mpaka ulipie.',
                'subscription_status' => $status,
            ], 423);
        }

        if ($status === 'expired' || ($subscription->end_date && now()->startOfDay()->greaterThan($subscription->end_date->copy()->addDays(7)))) {
            return response()->json([
                'message' => 'Kipindi cha malipo kimeisha (ikiwa ni pamoja na siku 7 za grace). Akaunti iko read-only mpaka ulipie.',
                'subscription_status' => 'read_only',
            ], 423);
        }

        return $next($request);
    }
}
