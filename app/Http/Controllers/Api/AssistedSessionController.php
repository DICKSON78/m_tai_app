<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AssistedSession;
use App\Models\AuditLog;
use App\Models\Business;
use App\Models\Order;
use App\Models\Product;
use App\Models\ProductUnit;
use App\Models\User;
use App\Models\UserNotification;
use App\Services\SubscriptionLifecycle;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Du4Me / Do for Me (Req §5–6).
 *
 * A shop assistant (owner or employee of the selling shop) prepares a NEW
 * order for another customer. The customer code / shop code only locates the
 * account; it is not a login. The account holder authorises this one task
 * in-app (or reads out the single-use code shown in their app), then confirms
 * the final items and amount. The order is created in the customer's name at
 * that point and the assistant's access ends. The assistant never receives a
 * token for the customer and none of these endpoints expose the customer's
 * orders, history, profile or balances.
 */
class AssistedSessionController extends Controller
{
    // ---- Assistant side ----------------------------------------------------

    /** Shops the signed-in user may run Du4Me for (owned or employed at). */
    public function shops(Request $request)
    {
        $user = $request->user();
        $ids = $user->businesses()->pluck('id')->merge($user->employees()->pluck('business_id'))->unique();
        $rows = Business::whereIn('id', $ids)->where('status', 'active')->get()
            ->map(fn ($b) => ['id' => $b->id, 'name' => $b->name, 'logo_url' => $b->logo_url]);

        return response()->json(['data' => $rows->values()]);
    }

    /** Step 2: minimal identifying details for a Customer ID or Shop ID. */
    public function lookup(Request $request)
    {
        $data = $request->validate([
            'business_id' => 'required|integer',
            'code' => 'required|string|max:40',
        ]);
        $shop = $this->assistantShop($request, (int) $data['business_id']);
        [$target, $targetBusiness] = $this->locate($data['code']);
        $this->assertEligible($request->user(), $shop, $target);

        return response()->json(['data' => $this->maskedTarget($target, $targetBusiness)]);
    }

    /** Step 4: ask the account holder to authorise this assisted purchase. */
    public function store(Request $request)
    {
        $data = $request->validate([
            'business_id' => 'required|integer',
            'code' => 'required|string|max:40',
        ]);
        $user = $request->user();
        $shop = $this->assistantShop($request, (int) $data['business_id']);
        [$target, $targetBusiness] = $this->locate($data['code']);
        $this->assertEligible($user, $shop, $target);

        // One open request per assistant/customer/shop: a repeat replaces the old one.
        AssistedSession::where('assistant_user_id', $user->id)
            ->where('target_user_id', $target->id)
            ->where('business_id', $shop->id)
            ->whereIn('status', [AssistedSession::REQUESTED])
            ->get()
            ->each(fn ($s) => $s->forceFill(['status' => AssistedSession::REVOKED, 'otp_encrypted' => null, 'closed_at' => now(), 'close_reason' => 'replaced'])->save());

        $session = AssistedSession::create([
            'business_id' => $shop->id,
            'assistant_user_id' => $user->id,
            'target_user_id' => $target->id,
            'target_business_id' => $targetBusiness?->id,
            'status' => AssistedSession::REQUESTED,
        ]);
        $session->issueCode();

        $this->notify($target, __('Du4Me request from :shop', ['shop' => $shop->name]),
            __(':name at :shop wants to prepare an order for you. Open M-TAI to approve or decline.', ['name' => $user->name, 'shop' => $shop->name]),
            $session);
        $this->audit('assisted_session_requested', $session);

        return response()->json(['message' => __('Authorization request sent to the customer.'), 'data' => $this->assistantView($session)], 201);
    }

    /** Assistant's own sessions (optionally for one shop). */
    public function index(Request $request)
    {
        $q = AssistedSession::with(['business', 'target', 'targetBusiness'])
            ->where('assistant_user_id', $request->user()->id)
            ->latest()
            ->limit(50);
        if ($request->filled('business_id')) {
            $q->where('business_id', (int) $request->input('business_id'));
        }
        $rows = $q->get()->each->expireIfDue();

        return response()->json(['data' => $rows->map(fn ($s) => $this->assistantView($s))->values()]);
    }

    public function show(Request $request, AssistedSession $session)
    {
        $user = $request->user();
        $session->expireIfDue();
        if ($session->assistant_user_id === $user->id) {
            return response()->json(['data' => $this->assistantView($session)]);
        }
        if ($session->target_user_id === $user->id) {
            return response()->json(['data' => $this->targetView($session)]);
        }
        abort(404);
    }

    /** Step 4 (alternative): the customer read the code from their app to the assistant. */
    public function verify(Request $request, AssistedSession $session)
    {
        $data = $request->validate(['code' => 'required|string|size:6']);
        $session = $this->ownedByAssistant($request, $session);

        if ($session->expireIfDue() || $session->status !== AssistedSession::REQUESTED) {
            return response()->json(['message' => __('This authorization code is no longer valid. Send a new request.')], 422);
        }

        $ok = DB::transaction(function () use ($session, $data) {
            $locked = AssistedSession::whereKey($session->id)->lockForUpdate()->first();
            if ($locked->status !== AssistedSession::REQUESTED || ! $locked->otp_encrypted) {
                return null;
            }
            if ($locked->otp_attempts >= AssistedSession::OTP_MAX_ATTEMPTS) {
                $locked->forceFill(['status' => AssistedSession::REVOKED, 'otp_encrypted' => null, 'closed_at' => now(), 'close_reason' => 'too_many_attempts'])->save();

                return false;
            }
            if (! hash_equals(Crypt::decryptString($locked->otp_encrypted), $data['code'])) {
                $locked->increment('otp_attempts');

                return false;
            }
            $this->authorize($locked, 'code');

            return $locked;
        });

        if (! $ok) {
            $session->refresh();
            $this->audit('assisted_session_code_failed', $session);

            return response()->json([
                'message' => $session->status === AssistedSession::REVOKED
                    ? __('Too many wrong codes. Send a new request.')
                    : __('The code is incorrect.'),
            ], 422);
        }

        return response()->json(['message' => __('Authorized. You can now prepare the order.'), 'data' => $this->assistantView($ok)]);
    }

    /** Step 6: save the items for this store only. */
    public function saveDraft(Request $request, AssistedSession $session)
    {
        $data = $request->validate([
            'items' => 'required|array|min:1|max:200',
            'items.*.product_id' => 'required|integer',
            'items.*.product_unit_id' => 'nullable|integer',
            'items.*.quantity' => 'required|integer|min:1|max:100000',
            'notes' => 'nullable|string|max:1000',
            'delivery_address' => 'nullable|string|max:500',
            'payment_method' => 'nullable|in:cash,mobile_money,bank_transfer,card,other',
        ]);
        $session = $this->ownedByAssistant($request, $session);
        $this->assertWorkspaceOpen($session, [AssistedSession::AUTHORIZED, AssistedSession::ORDER_DRAFT]);

        [$lines, $total] = $this->priceLines($session->business_id, $data['items']);

        $session->forceFill([
            'status' => AssistedSession::ORDER_DRAFT,
            'draft_items' => $lines,
            'draft_total' => $total,
            'draft_notes' => $data['notes'] ?? null,
            'delivery_address' => $data['delivery_address'] ?? null,
            'payment_method' => $data['payment_method'] ?? 'cash',
        ])->save();

        return response()->json(['message' => __('Draft saved.'), 'data' => $this->assistantView($session)]);
    }

    /** Step 7: send the draft to the customer for review and confirmation. */
    public function submit(Request $request, AssistedSession $session)
    {
        $session = $this->ownedByAssistant($request, $session);
        $this->assertWorkspaceOpen($session, [AssistedSession::ORDER_DRAFT]);

        // Re-price now so the customer sees current store prices.
        [$lines, $total] = $this->priceLines($session->business_id, $session->draft_items ?? []);
        $session->forceFill([
            'status' => AssistedSession::SUBMITTED,
            'draft_items' => $lines,
            'draft_total' => $total,
            'submitted_at' => now(),
            'expires_at' => now()->addHours(AssistedSession::CONFIRM_HOURS),
            'customer_note' => null,
        ])->save();

        $this->notify($session->target, __('Please confirm your order from :shop', ['shop' => $session->business->name]),
            __('Review the items and total (TZS :total) before the order is placed.', ['total' => number_format((float) $total)]),
            $session);
        $this->audit('assisted_session_submitted', $session);

        return response()->json(['message' => __('Sent to the customer for confirmation.'), 'data' => $this->assistantView($session)]);
    }

    public function cancel(Request $request, AssistedSession $session)
    {
        $session = $this->ownedByAssistant($request, $session);

        return $this->revoke($session, 'assistant_cancelled');
    }

    // ---- Account-holder side ----------------------------------------------

    /** Requests waiting for me: approvals and orders to confirm. */
    public function incoming(Request $request)
    {
        $rows = AssistedSession::with(['business', 'assistant'])
            ->where('target_user_id', $request->user()->id)
            ->where(fn ($q) => $q->whereIn('status', AssistedSession::OPEN)->orWhere('updated_at', '>=', now()->subDays(7)))
            ->latest()
            ->limit(50)
            ->get()
            ->each->expireIfDue();

        return response()->json(['data' => $rows->map(fn ($s) => $this->targetView($s))->values()]);
    }

    /** Step 4: in-app approval by the account holder. */
    public function approve(Request $request, AssistedSession $session)
    {
        $session = $this->ownedByTarget($request, $session);
        if ($session->expireIfDue() || $session->status !== AssistedSession::REQUESTED) {
            return response()->json(['message' => __('This request is no longer waiting for approval.')], 422);
        }
        $this->authorize($session, 'in_app');

        return response()->json(['message' => __('Approved. The assistant can now prepare your order.'), 'data' => $this->targetView($session)]);
    }

    public function decline(Request $request, AssistedSession $session)
    {
        $session = $this->ownedByTarget($request, $session);

        return $this->revoke($session, 'customer_declined');
    }

    /** Step 7: send the draft back with a note (e.g. "make it 3 cartons"). */
    public function sendBack(Request $request, AssistedSession $session)
    {
        $data = $request->validate(['note' => 'nullable|string|max:500']);
        $session = $this->ownedByTarget($request, $session);
        if ($session->expireIfDue() || $session->status !== AssistedSession::SUBMITTED) {
            return response()->json(['message' => __('There is no order waiting for your confirmation.')], 422);
        }
        $session->forceFill([
            'status' => AssistedSession::ORDER_DRAFT,
            'customer_note' => $data['note'] ?? null,
            'expires_at' => now()->addMinutes(AssistedSession::WORKSPACE_MINUTES),
        ])->save();
        $this->notify($session->assistant, __('Order sent back for changes'), $data['note'] ?? __('The customer asked for changes.'), $session);
        $this->audit('assisted_session_sent_back', $session);

        return response()->json(['message' => __('Sent back to the assistant.'), 'data' => $this->targetView($session)]);
    }

    /**
     * Step 7 → 10: the customer accepts the final items and amount. The order is
     * placed in the customer's own name through the normal store checkout, the
     * assistant is recorded as placed_by, and the assisted session closes.
     */
    public function confirm(Request $request, AssistedSession $session)
    {
        $session = $this->ownedByTarget($request, $session);
        if ($session->expireIfDue() || $session->status !== AssistedSession::SUBMITTED) {
            return response()->json(['message' => __('There is no order waiting for your confirmation.')], 422);
        }

        $claimed = AssistedSession::whereKey($session->id)->where('status', AssistedSession::SUBMITTED)
            ->update(['status' => 'CONFIRMING', 'updated_at' => now()]);
        if (! $claimed) {
            return response()->json(['message' => __('This order was already confirmed.')], 409);
        }

        $customer = $request->user();
        $checkout = Request::create('/api/assisted-checkout', 'POST', [
            'items' => collect($session->draft_items)->map(fn ($l) => [
                'product_id' => $l['product_id'],
                'product_unit_id' => $l['product_unit_id'] ?? null,
                'quantity' => $l['quantity'],
                'price' => $l['unit_price'],
            ])->all(),
            'customer_name' => $customer->name,
            'customer_phone' => $customer->phone ?: ($customer->user_code ?: 'N/A'),
            'delivery_address' => $session->delivery_address,
            'payment_method' => $session->payment_method ?: 'cash',
            'notes' => trim(__('Du4Me order prepared by :name.', ['name' => $session->assistant->name]).' '.($session->draft_notes ?? '')),
            'idempotency_key' => 'du4me-'.$session->id,
        ]);
        $checkout->headers->set('Accept', 'application/json');
        $checkout->setUserResolver(fn () => $customer);
        $checkout->attributes->set('personal_mode', true);

        try {
            $response = app(OrderController::class)->storeCheckout($checkout, $session->business);
        } catch (\Illuminate\Validation\ValidationException $e) {
            $session->forceFill(['status' => AssistedSession::SUBMITTED])->save();

            return response()->json(['message' => collect($e->errors())->flatten()->first()], 422);
        }

        if ($response->getStatusCode() !== 201) {
            $session->forceFill(['status' => AssistedSession::SUBMITTED])->save();

            return $response;
        }

        $orderId = $response->getData(true)['orders'][0]['id'] ?? null;
        $order = Order::find($orderId);
        $order?->forceFill(['placed_by' => $session->assistant_user_id, 'assisted_session_id' => $session->id])->save();

        $session->forceFill([
            'status' => AssistedSession::CLOSED,
            'order_id' => $order?->id,
            'closed_at' => now(),
            'close_reason' => 'order_confirmed',
            'otp_encrypted' => null,
        ])->save();

        $this->notify($session->assistant, __('Order confirmed'),
            __(':name confirmed the order #:code.', ['name' => AssistedSession::maskName($customer->name), 'code' => $order?->transaction_code]), $session);
        $this->audit('assisted_session_closed', $session, ['order_id' => $order?->id]);

        return response()->json([
            'message' => __('Order placed. Thank you for confirming.'),
            'data' => $this->targetView($session->fresh()),
            'order' => $order ? ['id' => $order->id, 'transaction_code' => $order->transaction_code, 'total' => $order->total] : null,
        ], 201);
    }

    // ---- Helpers -----------------------------------------------------------

    /** The assistant must be the owner or an employee of the selling shop. */
    private function assistantShop(Request $request, int $businessId): Business
    {
        $user = $request->user();
        $allowed = $user->businesses()->pluck('id')->merge($user->employees()->pluck('business_id'));
        abort_unless($allowed->contains($businessId), 403, __('Du4Me is available only to staff of the selling shop.'));

        $shop = Business::findOrFail($businessId);
        if ($shop->status !== 'active' || app(SubscriptionLifecycle::class)->isDormant($shop)) {
            abort(422, __('This shop is not accepting new orders.'));
        }

        return $shop;
    }

    /** Customer ID (user code) or Shop ID (business code). A locator, never a credential. */
    private function locate(string $code): array
    {
        $code = strtoupper(trim($code));
        $user = User::where('user_code', $code)->first();
        if ($user) {
            return [$user, null];
        }
        $business = Business::where('business_code', $code)->first();
        if ($business && $business->user) {
            return [$business->user, $business];
        }
        abort(404, __('No M-TAI account matches this Customer ID or Shop ID.'));
    }

    private function assertEligible(User $assistant, Business $shop, User $target): void
    {
        if ($target->id === $assistant->id) {
            abort(422, __('You cannot start Du4Me for your own account.'));
        }
        if (! $target->is_active || $target->role === 'admin') {
            abort(422, __('This account cannot receive Du4Me orders.'));
        }
        // A shop does not place a Du4Me order with itself.
        if ($shop->user_id === $target->id) {
            abort(422, __('This account owns the selling shop.'));
        }
    }

    private function maskedTarget(User $target, ?Business $business): array
    {
        return [
            'name' => AssistedSession::maskName($target->name),
            'city' => $target->region ?: $business?->region ?: null,
            'shop' => $business ? AssistedSession::maskName($business->name) : null,
            'kind' => $business ? 'shop' : 'customer',
        ];
    }

    private function ownedByAssistant(Request $request, AssistedSession $session): AssistedSession
    {
        abort_unless($session->assistant_user_id === $request->user()->id, 404);

        return $session;
    }

    private function ownedByTarget(Request $request, AssistedSession $session): AssistedSession
    {
        abort_unless($session->target_user_id === $request->user()->id, 404);

        return $session;
    }

    private function assertWorkspaceOpen(AssistedSession $session, array $statuses): void
    {
        if ($session->expireIfDue()) {
            abort(422, __('This Du4Me session has expired. Ask the customer for a new authorization.'));
        }
        if (! in_array($session->status, $statuses, true)) {
            abort(422, __('This Du4Me session is not open for changes.'));
        }
    }

    private function authorize(AssistedSession $session, string $via): void
    {
        $session->forceFill([
            'status' => AssistedSession::AUTHORIZED,
            'otp_encrypted' => null, // single use: never replayable
            'authorized_at' => now(),
            'authorized_via' => $via,
            'expires_at' => now()->addMinutes(AssistedSession::WORKSPACE_MINUTES),
        ])->save();
        $this->notify($session->assistant, __('Du4Me authorized'), __('You can now prepare the order.'), $session);
        $this->audit('assisted_session_authorized', $session, ['via' => $via]);
    }

    private function revoke(AssistedSession $session, string $reason)
    {
        if (! $session->isOpen()) {
            return response()->json(['message' => __('This Du4Me session is already closed.')], 422);
        }
        $session->forceFill(['status' => AssistedSession::REVOKED, 'otp_encrypted' => null, 'closed_at' => now(), 'close_reason' => $reason])->save();
        $this->audit('assisted_session_revoked', $session, ['reason' => $reason]);

        return response()->json(['message' => __('Du4Me session closed.'), 'data' => ['id' => $session->id, 'status' => $session->status]]);
    }

    /** Only products of THIS store, priced by the store's own unit price. */
    private function priceLines(int $businessId, array $items): array
    {
        $products = Product::where('business_id', $businessId)
            ->whereIn('id', collect($items)->pluck('product_id'))
            ->get()->keyBy('id');

        $lines = [];
        $total = 0;
        foreach ($items as $item) {
            $product = $products->get((int) $item['product_id']);
            if (! $product || ! $product->isOrderable()) {
                abort(422, __('A product in this order is not available in this store.'));
            }
            $unit = null;
            if (! empty($item['product_unit_id'])) {
                $unit = ProductUnit::where('id', $item['product_unit_id'])->where('product_id', $product->id)->first();
                abort_unless($unit, 422, __('The selected unit is not registered for ":name".', ['name' => $product->name]));
            } elseif ($product->units()->exists()) {
                $unit = $product->units()->first();
            }
            $price = round((float) ($unit ? $unit->price : $product->selling_price), 2);
            $qty = (int) $item['quantity'];
            $lines[] = [
                'product_id' => $product->id,
                'product_unit_id' => $unit?->id,
                'name' => $product->name,
                'unit_label' => $unit?->unit_label ?? ($product->unit ?: null),
                'quantity' => $qty,
                'unit_price' => $price,
                'line_total' => round($price * $qty, 2),
            ];
            $total += $price * $qty;
        }

        return [$lines, round($total, 2)];
    }

    private function baseView(AssistedSession $s): array
    {
        return [
            'id' => $s->id,
            'status' => $s->status,
            'shop' => ['id' => $s->business_id, 'name' => $s->business?->name],
            'items' => $s->draft_items ?? [],
            'total' => $s->draft_total !== null ? (float) $s->draft_total : null,
            'notes' => $s->draft_notes,
            'delivery_address' => $s->delivery_address,
            'payment_method' => $s->payment_method,
            'customer_note' => $s->customer_note,
            'authorized_via' => $s->authorized_via,
            'code_expires_at' => $s->status === AssistedSession::REQUESTED ? $s->otp_expires_at : null,
            'expires_at' => $s->expires_at,
            'submitted_at' => $s->submitted_at,
            'closed_at' => $s->closed_at,
            'close_reason' => $s->close_reason,
            'order_id' => $s->order_id,
            'created_at' => $s->created_at,
        ];
    }

    /** The assistant sees a masked customer: no phone, email, orders or balances. */
    private function assistantView(AssistedSession $s): array
    {
        return $this->baseView($s) + [
            'role' => 'assistant',
            'customer' => $this->maskedTarget($s->target, $s->targetBusiness),
        ];
    }

    /** The account holder sees who is helping, and the code while it is valid. */
    private function targetView(AssistedSession $s): array
    {
        return $this->baseView($s) + [
            'role' => 'customer',
            'assistant' => ['name' => $s->assistant?->name],
            'code' => $s->currentCode(),
        ];
    }

    private function notify(?User $user, string $title, string $body, AssistedSession $session): void
    {
        if (! $user) {
            return;
        }
        $isTarget = $user->id === $session->target_user_id;
        $prefix = match ($user->role) {
            'business_owner' => 'owner',
            'employee' => 'employee',
            default => 'customer',
        };
        $link = $isTarget ? "/{$prefix}/assist-requests" : "/{$prefix}/du4me-assist?session={$session->id}";

        UserNotification::create([
            'user_id' => $user->id,
            'title' => $title,
            'message' => $body,
            'type' => 'assisted_session',
            'link' => $link,
        ]);

        try {
            PushNotificationController::sendNotification($user, $title, $body, [
                'type' => 'assisted_session',
                'session_id' => (string) $session->id,
                'side' => $isTarget ? 'customer' : 'assistant',
                'link' => $link,
            ]);
        } catch (\Throwable $e) {
            Log::warning('Du4Me push failed', ['session' => $session->id, 'error' => $e->getMessage()]);
        }
    }

    private function audit(string $action, AssistedSession $s, array $extra = []): void
    {
        AuditLog::log($action, $s, null, [
            'status' => $s->status,
            'business_id' => $s->business_id,
            'assistant_user_id' => $s->assistant_user_id,
            'target_user_id' => $s->target_user_id,
        ] + $extra);
    }
}
