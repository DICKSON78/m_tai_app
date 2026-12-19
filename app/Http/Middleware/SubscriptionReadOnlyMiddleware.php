<?php

namespace App\Http\Middleware;

use App\Models\Delivery;
use App\Models\Order;
use App\Services\SubscriptionLifecycle;
use Carbon\CarbonInterface;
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
        $state = $lifecycle->stateFromSubscription($subscription);
        if ($state['state'] === 'dormant') {
            // Req §10/§14: a dormant shop keeps fulfilling orders it already had.
            $cutoff = $state['dormant_at'] ?? $subscription->updated_at;
            if ($this->isFulfilmentOfExistingOrder($request, (int) $businessId, $user, $cutoff)) {
                return $next($request);
            }

            return response()->json([
                'message' => __('The subscription period has ended (including the 7-day grace period). The account is read-only until payment is made.'),
                'subscription_status' => 'read_only',
            ], 423);
        }

        return $next($request);
    }

    /**
     * P9 allow-list: order handling, stock confirmation, packing stages and
     * delivery actions for orders created before the shop went dormant.
     * New orders, products, stock edits and everything else stay read-only.
     */
    private function isFulfilmentOfExistingOrder(Request $request, int $businessId, $user, ?CarbonInterface $cutoff): bool
    {
        $path = trim($request->path(), '/');
        $ownsBusiness = fn ($id) => $id && $user->businesses()->whereKey($id)->exists();
        $before = fn ($model) => $model && $model->created_at && (! $cutoff || $model->created_at->lte($cutoff));

        if (preg_match('#^api/owner/orders/(\d+)/(claim|release|stage|status|stock-confirmation|verify)$#', $path, $m)) {
            $order = Order::find((int) $m[1]);

            return $order && $ownsBusiness($order->business_id) && $before($order);
        }

        if (preg_match('#^api/owner/businesses/(\d+)/deliveries/(\d+)(/(assign|status|negotiation))?$#', $path, $m)) {
            $delivery = Delivery::with('order')->find((int) $m[2]);
            if (! $delivery || (int) $delivery->business_id !== (int) $m[1] || ! $ownsBusiness($delivery->business_id)) {
                return false;
            }

            return $delivery->order ? $before($delivery->order) : $before($delivery);
        }

        if ($request->isMethod('POST') && preg_match('#^api/owner/businesses/(\d+)/deliveries$#', $path, $m)) {
            $order = $request->input('order_id') ? Order::find((int) $request->input('order_id')) : null;

            return $order && (int) $order->business_id === (int) $m[1] && $ownsBusiness($order->business_id) && $before($order);
        }

        return false;
    }
}
