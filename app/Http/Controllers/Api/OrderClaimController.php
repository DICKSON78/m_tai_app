<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Order;
use Illuminate\Http\Request;

/**
 * Requirements §8: an attendant/packaging staff member claims an incoming
 * order; claimed_by, claim time, packaging stage and completion time are
 * recorded. The claim is a single conditional UPDATE so two staff members
 * cannot claim the same order concurrently.
 */
class OrderClaimController extends Controller
{
    public const STAGES = ['preparing', 'packed', 'ready'];

    public function claim(Request $request, Order $order)
    {
        $user = $request->user();
        $this->authorizeStaff($request, $order);

        if (in_array($order->status, ['completed', 'cancelled'], true)) {
            return response()->json(['message' => __('This order is already closed.')], 422);
        }

        $claimed = Order::whereKey($order->id)
            ->whereNull('claimed_by')
            ->update(['claimed_by' => $user->id, 'claimed_at' => now(), 'packaging_stage' => 'preparing', 'stage_completed_at' => null]);

        $order->refresh();
        if (! $claimed && (int) $order->claimed_by !== (int) $user->id) {
            return response()->json([
                'message' => __('This order is already claimed by :name.', ['name' => $order->claimer?->name ?? __('another employee')]),
                'claimed_by' => $order->claimer?->only(['id', 'name']),
                'claimed_at' => $order->claimed_at,
            ], 409);
        }

        if ($claimed) {
            $this->audit($request, $order, 'order_claimed', [], ['claimed_by' => $user->id, 'packaging_stage' => 'preparing']);
        }

        return response()->json(['message' => __('You claimed this order.'), 'order' => $this->payload($order)]);
    }

    public function release(Request $request, Order $order)
    {
        $user = $request->user();
        $this->authorizeStaff($request, $order);

        $isClaimer = (int) $order->claimed_by === (int) $user->id;
        $isOwner = $user->businesses()->whereKey($order->business_id)->exists();
        if (! $order->claimed_by) {
            return response()->json(['message' => __('This order has not been claimed.')], 422);
        }
        if (! $isClaimer && ! $isOwner) {
            return response()->json(['message' => 'Aliyechukua agizo au mmiliki tu anaweza kuliachia.'], 403);
        }

        $old = $order->only(['claimed_by', 'packaging_stage']);
        $order->update(['claimed_by' => null, 'claimed_at' => null, 'packaging_stage' => null, 'stage_completed_at' => null]);
        $this->audit($request, $order, 'order_released', $old, ['claimed_by' => null]);

        return response()->json(['message' => 'Agizo limeachiwa.', 'order' => $this->payload($order->fresh())]);
    }

    public function stage(Request $request, Order $order)
    {
        $user = $request->user();
        $this->authorizeStaff($request, $order);

        $validated = $request->validate(['stage' => 'required|in:'.implode(',', self::STAGES)]);

        if ((int) $order->claimed_by !== (int) $user->id) {
            return response()->json(['message' => __('Claim the order before changing its packing stage.')], 409);
        }

        $current = array_search($order->packaging_stage, self::STAGES, true);
        $next = array_search($validated['stage'], self::STAGES, true);
        if ($current !== false && $next < $current) {
            return response()->json(['message' => __('The packing stage cannot move backwards.')], 422);
        }

        $old = ['packaging_stage' => $order->packaging_stage];
        $order->update([
            'packaging_stage' => $validated['stage'],
            'stage_completed_at' => $validated['stage'] === 'ready' ? now() : null,
        ]);
        $this->audit($request, $order, 'order_stage', $old, ['packaging_stage' => $validated['stage']]);

        return response()->json(['message' => __('Stage updated.'), 'order' => $this->payload($order->fresh())]);
    }

    private function authorizeStaff(Request $request, Order $order): void
    {
        $user = $request->user();
        $allowed = $user->businesses()->pluck('id')
            ->merge($user->employees()->pluck('business_id'))
            ->unique();

        if (! $allowed->contains($order->business_id)) {
            abort(403, __('You do not have access to this order.'));
        }
    }

    private function payload(Order $order): array
    {
        $order->loadMissing('claimer:id,name');

        return [
            'id' => $order->id,
            'transaction_code' => $order->transaction_code,
            'status' => $order->status,
            'claimed_by' => $order->claimed_by,
            'claimer' => $order->claimer?->only(['id', 'name']),
            'claimed_at' => $order->claimed_at,
            'packaging_stage' => $order->packaging_stage,
            'stage_completed_at' => $order->stage_completed_at,
        ];
    }

    private function audit(Request $request, Order $order, string $action, array $old, array $new): void
    {
        AuditLog::create([
            'user_id' => $request->user()->id,
            'action' => $action,
            'model_type' => Order::class,
            'model_id' => $order->id,
            'old_values' => $old,
            'new_values' => $new,
            'ip_address' => $request->ip(),
            'user_agent' => mb_substr((string) $request->userAgent(), 0, 255),
            'description' => "Order {$order->transaction_code}: {$action}",
        ]);
    }
}
