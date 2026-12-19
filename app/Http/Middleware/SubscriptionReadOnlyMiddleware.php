<?php

namespace App\Http\Middleware;

use App\Services\SubscriptionLifecycle;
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

        $lifecycle = app(SubscriptionLifecycle::class);
        $subscription = $lifecycle->latestFor((int) $businessId);

        // Backward compatible: no subscription record => no lock.
        if (!$subscription) {
            return $next($request);
        }

        $status = strtolower((string) $subscription->status);
        if (in_array($status, ['suspended', 'cancelled'], true)) {
            return response()->json([
                'message' => __('Your subscription is suspended. You can only view data until payment is made.'),
                'subscription_status' => $status,
            ], 423);
        }

        // D-17: grace is 7 days after the due date, EAT cutoff 23:59:59.
        if ($lifecycle->stateFromSubscription($subscription)['state'] === 'dormant') {
            return response()->json([
                'message' => __('The subscription period has ended (including the 7-day grace period). The account is read-only until payment is made.'),
                'subscription_status' => 'read_only',
            ], 423);
        }

        return $next($request);
    }
}
