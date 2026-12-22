<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Business;
use App\Models\Customer;
use App\Models\Delivery;
use App\Models\Transporter;
use App\Services\DeliveryDispatchService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class DeliveryController extends Controller
{
    private function dispatch(): DeliveryDispatchService
    {
        return app(DeliveryDispatchService::class);
    }

    private function loadRelations(Delivery $delivery): Delivery
    {
        return $delivery->load([
            'order:id,transaction_code,total',
            'business:id,business_name',
            'customer:id,full_name,phone',
            'transporter:id,full_name,phone,vehicle_type,plate_number',
        ]);
    }

    public function index(Request $request, Business $business)
    {
        if ($business->user_id !== $request->user()->id) {
            abort(403);
        }

        $query = $business->deliveries()
            ->with([
                'order:id,transaction_code,total',
                'customer:id,full_name,phone',
                'transporter:id,full_name,phone',
            ]);

        if ($request->has('status')) {
            $query->where('status', $request->status);
        }

        if ($request->has('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('pickup_location', 'like', "%{$search}%")
                    ->orWhere('destination', 'like', "%{$search}%")
                    ->orWhere('item_description', 'like', "%{$search}%");
            });
        }

        $page = $query->orderBy('created_at', 'desc')->paginate(20);
        $user = $request->user();
        $page->getCollection()->each(fn (Delivery $d) => $d->revealCompletionCodeFor($user));

        return response()->json($page);
    }

    public function store(Request $request, Business $business)
    {
        if ($business->user_id !== $request->user()->id) {
            abort(403);
        }

        $validated = $request->validate([
            'order_id' => 'nullable|exists:orders,id',
            'customer_id' => 'required|exists:customers,id',
            'goods_category' => 'required|string|max:255',
            'item_description' => 'required|string|max:1000',
            'quantity' => 'required|integer|min:1',
            'pickup_location' => 'required|string|max:500',
            'destination' => 'required|string|max:500',
            'offered_price' => 'required|numeric|min:0',
            'is_negotiable' => 'sometimes|boolean',
            'pickup_latitude' => 'nullable|numeric|between:-90,90',
            'pickup_longitude' => 'nullable|numeric|between:-180,180',
            'destination_latitude' => 'nullable|numeric|between:-90,90',
            'destination_longitude' => 'nullable|numeric|between:-180,180',
        ]);

        if (! empty($validated['order_id'])) {
            $order = $business->orders()->where('id', $validated['order_id'])->where('customer_id', $validated['customer_id'])->first();
            if (! $order) {
                return response()->json(['message' => __('That order does not belong to this business.')], 422);
            }
        }

        $delivery = $business->deliveries()->create([
            'order_id' => $validated['order_id'] ?? null,
            'customer_id' => $validated['customer_id'],
            'goods_category' => $validated['goods_category'],
            'item_description' => $validated['item_description'],
            'quantity' => $validated['quantity'],
            'pickup_location' => $validated['pickup_location'],
            'destination' => $validated['destination'],
            'offered_price' => $validated['offered_price'],
            'is_negotiable' => $validated['is_negotiable'] ?? true,
            'pickup_latitude' => $validated['pickup_latitude'] ?? null,
            'pickup_longitude' => $validated['pickup_longitude'] ?? null,
            'destination_latitude' => $validated['destination_latitude'] ?? null,
            'destination_longitude' => $validated['destination_longitude'] ?? null,
            'status' => 'pending',
        ]);

        // Uber/Bolt style: alert the nearest online transporter immediately.
        $offered = $this->dispatch()->offer($delivery);

        return response()->json([
            'message' => __('Delivery offer created.'),
            'offered' => $offered,
            'delivery' => $this->loadRelations($delivery),
        ], 201);
    }

    public function show(Request $request, ?Business $business = null, ?Delivery $delivery = null)
    {
        if (! $delivery) {
            abort(404);
        }

        if ($business) {
            if ($business->user_id !== $request->user()->id) {
                abort(403);
            }

            if ($delivery->business_id !== $business->id) {
                abort(404);
            }
        } else {
            $user = $request->user();
            $isOwner = $user->businesses()->whereKey($delivery->business_id)->exists();
            $isAssignedTransporter = $user->transporter && $delivery->transporter_id === $user->transporter->id;
            $isCustomer = $delivery->customer && $delivery->customer->user_id === $user->id;

            if (! $isOwner && ! $isAssignedTransporter && ! $isCustomer && $user->role !== 'admin') {
                abort(403);
            }
        }

        \App\Support\DeliveryCovers::attach([$delivery]);
        return response()->json($delivery->load([
            'order:id,transaction_code,total',
            'customer:id,full_name,phone',
            'transporter:id,full_name,phone,vehicle_type,plate_number',
        ])->revealCompletionCodeFor($request->user()));
    }

    public function personalShow(Request $request, Delivery $delivery)
    {
        if (! $delivery->customer || $delivery->customer->user_id !== $request->user()->id) {
            abort(404);
        }

        return response()->json($delivery->load([
            'order:id,transaction_code,total',
            'customer:id,full_name,phone',
            'transporter:id,full_name,phone,vehicle_type,plate_number',
        ])->revealCompletionCodeFor($request->user()));
    }

    public function update(Request $request, Business $business, Delivery $delivery)
    {
        if ($business->user_id !== $request->user()->id) {
            abort(403);
        }

        if ($delivery->business_id !== $business->id) {
            abort(404);
        }

        if (in_array($delivery->status, ['delivered', 'cancelled', 'transferred'])) {
            return response()->json(['message' => __('The delivery cannot be updated because it is completed or cancelled.')], 422);
        }

        $validated = $request->validate([
            'pickup_location' => 'sometimes|string|max:500',
            'destination' => 'sometimes|string|max:500',
            'offered_price' => 'sometimes|numeric|min:0',
            'is_negotiable' => 'sometimes|boolean',
            'goods_category' => 'sometimes|string|max:255',
            'item_description' => 'sometimes|string|max:1000',
            'pickup_latitude' => 'nullable|numeric|between:-90,90',
            'pickup_longitude' => 'nullable|numeric|between:-180,180',
            'destination_latitude' => 'nullable|numeric|between:-90,90',
            'destination_longitude' => 'nullable|numeric|between:-180,180',
        ]);

        $delivery->update($validated);

        return response()->json([
            'message' => __('Delivery updated.'),
            'delivery' => $delivery->fresh()->load([
                'order:id,transaction_code,total',
                'customer:id,full_name,phone',
                'transporter:id,full_name,phone',
            ]),
        ]);
    }

    public function status(Request $request, Business $business, Delivery $delivery)
    {
        if ($business->user_id !== $request->user()->id) {
            abort(403);
        }

        if ($delivery->business_id !== $business->id) {
            abort(404);
        }

        $validated = $request->validate([
            'status' => 'required|in:accepted,in_transit,delivered,cancelled',
        ]);

        $newStatus = $validated['status'];

        if (in_array($delivery->status, ['delivered', 'cancelled'])) {
            return response()->json(['message' => __('The delivery status can no longer be changed.')], 422);
        }

        $validTransitions = [
            'pending' => ['accepted', 'cancelled'],
            'accepted' => ['in_transit', 'cancelled'],
            'in_transit' => ['delivered', 'cancelled'],
        ];

        $allowed = $validTransitions[$delivery->status] ?? [];
        if (! in_array($newStatus, $allowed)) {
            return response()->json([
                'message' => __('The delivery status cannot change from ":from" to ":to".', ['from' => $delivery->status, 'to' => $newStatus]),
            ], 422);
        }

        // Transport spec §7 / D-10: a transporter-carried leg completes only
        // through the receiver's Delivery Completion Code. The shop may close
        // its own (no transporter) deliveries directly.
        if ($newStatus === 'delivered' && $delivery->transporter_id !== null && ! $delivery->completion_code_used_at) {
            return response()->json([
                'message' => __('Completing a delivery needs the receiver\'s Delivery Completion Code after they inspect the goods.'),
            ], 422);
        }

        $delivery->update(['status' => $newStatus]);

        if ($newStatus === 'in_transit' && $delivery->customer && $delivery->customer->user) {
            PushNotificationController::sendNotification(
                $delivery->customer->user,
                'Delivery picked up',
                __('Your goods have been picked up and are on the way to :place.', ['place' => $delivery->destination]),
                [
                    'type' => 'delivery_status',
                    'delivery_id' => $delivery->id,
                    'status' => $newStatus,
                ]
            );
        }

        if ($newStatus === 'delivered' && $delivery->customer && $delivery->customer->user) {
            PushNotificationController::sendNotification(
                $delivery->customer->user,
                'Delivered',
                __('The delivery is complete and arrived at :place.', ['place' => $delivery->destination]),
                [
                    'type' => 'delivery_status',
                    'delivery_id' => $delivery->id,
                    'status' => $newStatus,
                ]
            );
        }

        return response()->json([
            'message' => __('Delivery status updated.'),
            'delivery' => $delivery->fresh()->load([
                'order:id,transaction_code,total',
                'customer:id,full_name,phone',
                'transporter:id,full_name,phone',
            ]),
        ]);
    }

    public function transporters(Request $request, Business $business)
    {
        if ($business->user_id !== $request->user()->id) {
            abort(403);
        }

        $transporters = Transporter::where('is_active', true)
            ->orderBy('full_name')
            ->get(['id', 'full_name', 'phone', 'vehicle_type', 'plate_number']);

        return response()->json(['data' => $transporters]);
    }

    public function assignTransporter(Request $request, Business $business, Delivery $delivery)
    {
        if ($business->user_id !== $request->user()->id) {
            abort(403);
        }

        if ($delivery->business_id !== $business->id) {
            abort(404);
        }

        if ($delivery->status !== 'pending') {
            return response()->json(['message' => __('A transporter can only be assigned to a pending delivery.')], 422);
        }

        $validated = $request->validate([
            'transporter_id' => 'required|exists:transporters,id',
        ]);

        $transporter = Transporter::findOrFail($validated['transporter_id']);

        if (! $transporter->is_active) {
            return response()->json(['message' => __('The transporter is not active.')], 422);
        }

        // Reassigning replaces any offer that was still waiting for a response.
        if ($delivery->transporter_id !== null) {
            $delivery->update([
                'transporter_id' => null,
                'offered_at' => null,
                'offer_expires_at' => null,
            ]);
        }

        $offered = $this->dispatch()->offer($delivery->fresh(), [], $transporter);

        if (! $offered) {
            return response()->json([
                'message' => __('The offer cannot be sent to this transporter right now. Please try again.'),
            ], 422);
        }

        return response()->json([
            'message' => __('Offer sent to the transporter. Waiting for acceptance.'),
            'offered' => true,
            'delivery' => $this->loadRelations($delivery->fresh()),
        ]);
    }

    public function available(Request $request)
    {
        $this->dispatch()->expireStaleOffers(true);

        $deliveries = Delivery::where('status', 'pending')
            ->whereNull('transporter_id')
            ->with([
                'business:id,business_name',
                'customer:id,full_name,phone',
                'order:id,transaction_code,total',
            ])
            ->orderBy('created_at', 'desc')
            ->paginate(20);
        \App\Support\DeliveryCovers::attach($deliveries->getCollection());

        return response()->json($deliveries);
    }

    /** Offers currently reserved for the signed-in transporter (the Uber/Bolt request screen). */
    public function offers(Request $request)
    {
        $transporter = $request->user()->transporter;

        if (! $transporter) {
            return response()->json(['message' => __('Transporter not found.')], 404);
        }

        $this->dispatch()->expireStaleOffers(true);

        $offers = Delivery::where('transporter_id', $transporter->id)
            ->where('status', 'pending')
            ->where(function ($query) {
                $query->whereNull('offer_expires_at')
                    ->orWhere('offer_expires_at', '>', now());
            })
            ->with([
                'order:id,transaction_code,total',
                'business:id,business_name',
                'customer:id,full_name,phone',
            ])
            ->orderBy('offered_at', 'desc')
            ->get();
        \App\Support\DeliveryCovers::attach($offers);

        return response()->json(['data' => $offers]);
    }

    public function customerDeliveries(Request $request)
    {
        // A person may be linked to one customer record per shop, so collect
        // all of them rather than only the first one.
        $customerIds = Customer::where('user_id', $request->user()->id)->pluck('id');

        if ($customerIds->isEmpty()) {
            return response()->json(['data' => []]);
        }

        $deliveries = Delivery::whereIn('customer_id', $customerIds)
            ->with([
                'order:id,transaction_code,total',
                'transporter:id,full_name,phone',
                'business:id,business_name',
            ])
            ->orderBy('created_at', 'desc')
            ->paginate(15);

        $user = $request->user();
        $deliveries->getCollection()->each(fn (Delivery $d) => $d->revealCompletionCodeFor($user));

        return response()->json($deliveries);
    }

    public function availableDeliveries(Request $request)
    {
        return $this->available($request);
    }

    public function myDeliveries(Request $request)
    {
        $transporter = $request->user()->transporter;

        if (!$transporter) {
            return response()->json(['message' => __('Transporter not found.')], 404);
        }

        $query = $transporter->deliveries()
            ->with([
                'order:id,transaction_code,total',
                'business:id,business_name',
                'customer:id,full_name,phone',
            ]);

        if ($request->has('status')) {
            $query->where('status', $request->status);
        }

        return response()->json($query->orderBy('created_at', 'desc')->paginate(20));
    }

    public function acceptDelivery(Request $request, Delivery $delivery)
    {
        $transporter = $request->user()->transporter;

        if (!$transporter) {
            return response()->json(['message' => __('Transporter not found.')], 404);
        }

        $result = DB::transaction(function () use ($delivery, $transporter) {
            $locked = Delivery::whereKey($delivery->id)->lockForUpdate()->first();

            if (! $locked) {
                return 'missing';
            }

            if ($locked->status !== 'pending') {
                return 'unavailable';
            }

            $isOfferedToMe = $locked->transporter_id === $transporter->id;
            $isOpenPoolClaim = $locked->transporter_id === null;

            if (! $isOfferedToMe && ! $isOpenPoolClaim) {
                return 'unavailable';
            }

            if ($isOfferedToMe && $locked->offer_expires_at && $locked->offer_expires_at->isPast()) {
                return 'expired';
            }

            $locked->update([
                'transporter_id' => $transporter->id,
                'status' => 'accepted',
                'accepted_at' => now(),
                'offered_at' => null,
                'offer_expires_at' => null,
                'auto_dispatched' => true,
            ]);

            return $locked;
        });

        if ($result === 'missing') {
            abort(404);
        }

        if (is_string($result)) {
            return response()->json([
                'message' => $result === 'expired'
                    ? __('The offer expired. The load was offered to another driver.')
                    : __('This delivery is no longer available.'),
            ], 422);
        }

        if ($result->business && $result->business->user) {
            PushNotificationController::sendNotification(
                $result->business->user,
                'Dereva amekubali',
                "{$transporter->full_name} amekubali kusafirisha mzigo kutoka {$result->pickup_location} kwenda {$result->destination}.",
                [
                    'type' => 'delivery_update',
                    'status' => 'accepted',
                    'delivery_id' => $result->id,
                    'link' => "/owner/deliveries?id={$result->id}",
                ]
            );
        }

        return response()->json([
            'message' => __('You accepted the delivery.'),
            'delivery' => $this->loadRelations($result),
        ]);
    }

    public function rejectDelivery(Request $request, Delivery $delivery)
    {
        $transporter = $request->user()->transporter;

        if (!$transporter) {
            return response()->json(['message' => __('Transporter not found.')], 404);
        }

        $validated = $request->validate([
            'reason' => 'nullable|string|max:1000',
        ]);

        $result = DB::transaction(function () use ($delivery, $transporter, $validated) {
            $locked = Delivery::whereKey($delivery->id)->lockForUpdate()->first();

            if (! $locked) {
                return 'missing';
            }

            if (in_array($locked->status, ['delivered', 'cancelled'])) {
                return 'final';
            }

            if ($locked->transporter_id !== $transporter->id) {
                return 'not_offered';
            }

            $locked->update([
                'transporter_id' => null,
                'offered_at' => null,
                'offer_expires_at' => null,
                'auto_dispatched' => false,
                'rejected' => true,
                'rejected_reason' => $validated['reason'] ?? null,
                'rejected_by' => $transporter->id,
            ]);

            return $locked;
        });

        if ($result === 'missing') {
            abort(404);
        }

        if (is_string($result)) {
            return response()->json([
                'message' => $result === 'final'
                    ? 'Usafirishaji huu hauwezi kukataliwa.'
                    : 'Ofa hii haisubiri majibu yako.',
            ], 422);
        }

        // Immediately pass the load to the next closest available transporter.
        $reoffered = false;
        try {
            $reoffered = $this->dispatch()->offer($result->fresh(), [$transporter->id]);
        } catch (\Throwable $exception) {
            Log::warning('Delivery re-offer failed', ['delivery' => $result->id, 'error' => $exception->getMessage()]);
        }

        if ($result->business && $result->business->user) {
            PushNotificationController::sendNotification(
                $result->business->user,
                $reoffered ? 'Ofa ilikataliwa - dereva mwingine amepewa' : 'Ofa ilikataliwa',
                $reoffered
                    ? __('The driver declined. The load was offered to another nearby driver.')
                    : __('The driver declined the offer. No other driver is nearby right now.'),
                [
                    'type' => 'delivery_status',
                    'delivery_id' => $result->id,
                    'status' => 'rejected',
                ]
            );
        }

        return response()->json([
            'message' => $reoffered
                ? __('You declined the delivery. The load was offered to another driver.')
                : __('You declined the delivery.'),
            'reoffered' => $reoffered,
            'delivery' => $this->loadRelations($result->fresh()),
        ]);
    }

    public function negotiateDelivery(Request $request, Delivery $delivery)
    {
        $transporter = $request->user()->transporter;

        if (!$transporter) {
            return response()->json(['message' => __('Transporter not found.')], 404);
        }

        if ($delivery->status !== 'pending'
            || ($delivery->transporter_id !== null && $delivery->transporter_id !== $transporter->id)) {
            return response()->json(['message' => __('This delivery is not open for negotiation.')], 422);
        }

        if (! $delivery->is_negotiable) {
            return response()->json(['message' => __('This offer does not accept price negotiation.')], 422);
        }

        $validated = $request->validate([
            'counter_price' => 'required|numeric|min:0',
        ]);

        $delivery->update([
            'counter_price' => $validated['counter_price'],
            'counter_status' => 'requested',
        ]);

        if ($delivery->business && $delivery->business->user) {
            PushNotificationController::sendNotification(
                $delivery->business->user,
                'Price negotiation',
                __('The transporter proposed a new price of :amount TZS.', ['amount' => number_format($validated['counter_price'], 2)]),
                [
                    'type' => 'delivery_negotiation',
                    'delivery_id' => $delivery->id,
                    'counter_price' => $validated['counter_price'],
                ]
            );
        }

        return response()->json([
            'message' => __('Your counter price has been sent.'),
            'delivery' => $delivery->fresh()->load([
                'order:id,transaction_code,total',
                'business:id,business_name',
                'customer:id,full_name,phone',
            ]),
        ]);
    }

    public function respondToNegotiation(Request $request, Business $business, Delivery $delivery)
    {
        if ($business->user_id !== $request->user()->id) {
            abort(403);
        }

        if ($delivery->business_id !== $business->id) {
            abort(404);
        }

        if (is_null($delivery->counter_price) || $delivery->counter_status !== 'requested') {
            return response()->json(['message' => __('There is no pending negotiation request.')], 422);
        }

        $validated = $request->validate([
            'decision' => 'required|in:accept,decline',
        ]);

        if ($validated['decision'] === 'accept') {
            $delivery->update([
                'offered_price' => $delivery->counter_price,
                'counter_status' => 'accepted',
            ]);
            $message = __('You accepted the counter price.');

            if ($delivery->transporter && $delivery->transporter->user) {
                PushNotificationController::sendNotification(
                    $delivery->transporter->user,
                    'Negotiation accepted',
                    __('Your counter price was accepted.'),
                    [
                        'type' => 'delivery_negotiation',
                        'delivery_id' => $delivery->id,
                    ]
                );
            }
        } else {
            $delivery->update(['counter_status' => 'declined']);
            $message = __('You declined the counter price.');
        }

        return response()->json([
            'message' => $message,
            'delivery' => $delivery->fresh()->load([
                'order:id,transaction_code,total',
                'customer:id,full_name,phone',
                'transporter:id,full_name,phone',
            ]),
        ]);
    }

    public function updateStatus(Request $request, Delivery $delivery)
    {
        $transporter = $request->user()->transporter;

        if (!$transporter) {
            return response()->json(['message' => __('Transporter not found.')], 404);
        }

        if ($delivery->transporter_id !== $transporter->id) {
            return response()->json(['message' => __('This delivery is not assigned to you.')], 403);
        }

        $validated = $request->validate([
            'status' => 'required|in:accepted,in_transit,delivered',
        ]);

        $newStatus = $validated['status'];

        if (in_array($delivery->status, ['delivered', 'cancelled'])) {
            return response()->json(['message' => __('The delivery status can no longer be changed.')], 422);
        }

        $validTransitions = [
            'pending' => ['accepted'],
            'accepted' => ['in_transit'],
            'in_transit' => ['delivered'],
        ];

        $allowed = $validTransitions[$delivery->status] ?? [];
        if (!in_array($newStatus, $allowed)) {
            return response()->json([
                'message' => __('The delivery status cannot change from ":from" to ":to".', ['from' => $delivery->status, 'to' => $newStatus]),
            ], 422);
        }

        if ($newStatus === 'delivered') {
            return response()->json([
                'message' => __('Enter the Delivery Completion Code from the receiver after they inspect the goods.'),
                'requires_completion_code' => true,
            ], 422);
        }

        $delivery->update(array_filter([
            'status' => $newStatus,
            'accepted_at' => $newStatus === 'accepted' ? now() : null,
        ]));

        return response()->json([
            'message' => __('Delivery status updated.'),
            'delivery' => $this->loadRelations($delivery->fresh()),
        ]);
    }

    /**
     * Transport spec §7 / D-10: the receiver (customer account, the shop for
     * walk-in customers, or admin) issues a one-time code for the active leg.
     * They inspect the goods first and only then give the code to the
     * transporter. The code is never returned to the transporter.
     */
    public function issueCompletionCode(Request $request, Delivery $delivery)
    {
        $user = $request->user();
        $this->authorizeReceiver($user, $delivery);

        if (! in_array($delivery->status, ['accepted', 'in_transit'], true)) {
            return response()->json(['message' => __('A completion code is only issued for a delivery in progress.')], 422);
        }
        if ($delivery->transporter_id === null) {
            return response()->json(['message' => __('This delivery has no transporter yet.')], 422);
        }

        $code = (string) random_int(100000, 999999);
        $delivery->update([
            'completion_code' => $code,
            'completion_code_expires_at' => now()->addHours(24),
            'completion_code_used_at' => null,
            'completion_confirmed_by' => null,
        ]);

        return response()->json([
            'message' => __('Completion code issued. Inspect the goods first, then give this code to the transporter.'),
            'delivery_id' => $delivery->id,
            'completion_code' => $code,
            'expires_at' => $delivery->fresh()->completion_code_expires_at,
            'notice' => 'Please inspect your goods before sharing the Delivery Completion Code.',
        ]);
    }

    /**
     * The assigned transporter enters the code the receiver gave them after
     * inspection. Single-use, expires after 24h, invalid after success.
     */
    public function confirmCompletion(Request $request, Delivery $delivery)
    {
        $user = $request->user();
        $isTransporter = $delivery->isAssignedTransporter($user);
        if (! $isTransporter && $user->role !== 'admin') {
            abort(403, __('Only the assigned transporter can enter the completion code.'));
        }

        $validated = $request->validate([
            'completion_code' => 'required|string|max:12',
        ]);

        if ($delivery->status !== 'in_transit') {
            return response()->json(['message' => __('The delivery must be in transit before it can be completed.')], 422);
        }
        if ($delivery->completion_code_used_at) {
            return response()->json(['message' => __('This code has already been used.')], 422);
        }
        $stored = $delivery->completion_code;
        if (! $stored || ! $delivery->completion_code_expires_at) {
            return response()->json(['message' => __('The receiver has not issued a completion code yet.')], 422);
        }
        if (now()->greaterThan($delivery->completion_code_expires_at)) {
            return response()->json(['message' => __('The completion code has expired. The receiver should issue a new one.')], 422);
        }
        if (! hash_equals((string) $stored, trim((string) $validated['completion_code']))) {
            return response()->json(['message' => __('The completion code is incorrect.')], 422);
        }

        $delivery->update([
            'status' => 'delivered',
            'completion_code_used_at' => now(),
            'completion_confirmed_by' => $user->id,
        ]);

        if ($delivery->customer && $delivery->customer->user) {
            try {
                PushNotificationController::sendNotification(
                    $delivery->customer->user,
                    'Delivered',
                    __('The delivery is complete and arrived at :place.', ['place' => $delivery->destination]),
                    ['type' => 'delivery_status', 'delivery_id' => $delivery->id, 'status' => 'delivered']
                );
            } catch (\Throwable $e) {
                Log::warning('Delivery completion push failed', ['delivery' => $delivery->id, 'error' => $e->getMessage()]);
            }
        }

        return response()->json([
            'message' => 'Uwasilishaji umethibitishwa na kukamilika.',
            'delivery' => $this->loadRelations($delivery->fresh()),
        ]);
    }

    /** D-10: admin/support can invalidate an active code; the receiver then reissues. */
    public function invalidateCompletionCode(Request $request, Delivery $delivery)
    {
        if ($delivery->completion_code_used_at) {
            return response()->json(['message' => __('The code has already been used; it cannot be revoked.')], 422);
        }

        $delivery->update([
            'completion_code' => null,
            'completion_code_expires_at' => null,
        ]);

        return response()->json(['message' => __('Completion code revoked.')]);
    }

    private function authorizeDeliveryParty($user, Delivery $delivery): void
    {
        if (! ($delivery->isReceiver($user) || $delivery->isAssignedTransporter($user))) {
            abort(403, __('You do not have permission to view this delivery.'));
        }
    }

    /**
     * P9 live tracking (Uber-style). Only the receiver side, the assigned
     * transporter and admins see the vehicle position (spec §10: minimum
     * necessary). Clients poll every ~15s, matching the location heartbeat.
     */
    public function tracking(Request $request, Delivery $delivery)
    {
        $user = $request->user();
        if (! $delivery->isReceiver($user) && ! $delivery->isAssignedTransporter($user)) {
            abort(403, __('You do not have permission to view this delivery.'));
        }

        // While someone watches a request, keep it moving: an offer that ran out goes to
        // the next nearest driver, and a waiting request is offered again (at most every 10 s).
        if ($delivery->status === 'pending' && \Illuminate\Support\Facades\Cache::add("dispatch-nudge:{$delivery->id}", 1, 10)) {
            $this->dispatch()->expireStaleOffers(true);
            $delivery->refresh();
            if ($delivery->status === 'pending' && $delivery->transporter_id === null) {
                $this->dispatch()->offer($delivery);
                $delivery->refresh();
            }
        }

        $point = fn ($lat, $lng) => ($lat !== null && $lng !== null)
            ? ['lat' => (float) $lat, 'lng' => (float) $lng]
            : null;

        $pickup = $point($delivery->pickup_latitude, $delivery->pickup_longitude);
        $destination = $point($delivery->destination_latitude, $delivery->destination_longitude);

        $vehicle = null;
        $distanceKm = null;
        $etaMinutes = null;
        $t = $delivery->transporter;
        $live = in_array($delivery->status, ['accepted', 'in_transit'], true);
        if ($t && $live && $t->latitude !== null && $t->longitude !== null) {
            $vehicle = [
                'lat' => (float) $t->latitude,
                'lng' => (float) $t->longitude,
                'updated_at' => optional($t->last_location_at)->toIso8601String(),
                'is_online' => (bool) $t->is_online,
            ];
            // Heading for the vehicle: to pickup while collecting, then to drop-off.
            $target = $delivery->status === 'accepted' ? ($pickup ?? $destination) : ($destination ?? null);
            if ($target) {
                $distanceKm = round($this->dispatch()->distanceKm($vehicle['lat'], $vehicle['lng'], $target['lat'], $target['lng']), 1);
                // Rough city estimate: road distance ≈ 1.3× straight line at ~25 km/h.
                $etaMinutes = (int) max(1, round(($distanceKm * 1.3) / 25 * 60));
            }
        }

        return response()->json([
            'delivery_id' => $delivery->id,
            'status' => $delivery->status,
            'pickup' => $pickup ? $pickup + ['label' => $delivery->pickup_location] : null,
            'destination' => $destination ? $destination + ['label' => $delivery->destination] : null,
            'pickup_label' => $delivery->pickup_location,
            'destination_label' => $delivery->destination,
            'vehicle' => $vehicle,
            'heading_to' => $delivery->status === 'accepted' ? 'pickup' : ($delivery->status === 'in_transit' ? 'destination' : null),
            'distance_km' => $distanceKm,
            'eta_minutes' => $etaMinutes,
            'transporter' => $t && $delivery->status !== 'pending' ? [
                'full_name' => $t->full_name,
                'vehicle_type' => $t->vehicle_type,
                'plate_number' => $t->plate_number,
                'phone' => $live ? $t->phone : null,
                'rating' => (float) $t->ratings,
            ] : null,
            // Uber-style request state for the receiver's screen.
            'searching' => $delivery->status === 'pending',
            'offered_to_driver' => $delivery->status === 'pending' && $delivery->hasActiveOffer(),
            'offer_expires_at' => $delivery->status === 'pending' ? optional($delivery->offer_expires_at)->toIso8601String() : null,
            'vehicle_type' => $delivery->vehicle_type,
            'fare' => $delivery->offered_price !== null ? (float) $delivery->offered_price : null,
            'trip_km' => $delivery->distance_km,
            'can_cancel' => $delivery->isReceiver($user) && in_array($delivery->status, ['pending', 'accepted'], true),
            'can_rate' => $delivery->isReceiver($user) && $delivery->status === 'delivered' && $delivery->transporter_id && ! $delivery->rated_at,
            'rating' => $delivery->rating,
            'poll_seconds' => $delivery->status === 'pending' ? 5 : 15,
        ]);
    }

    private function authorizeReceiver($user, Delivery $delivery): void
    {
        if (! $delivery->isReceiver($user)) {
            abort(403, __('Only the receiver can manage the completion code.'));
        }
    }

    /**
     * D-09: customer-visible transporter selection. M-TAI ranks/suggests
     * (closest online first, then rating); the receiver chooses. No hidden
     * reassignment.
     */
    public function availableTransporters(Request $request, Delivery $delivery)
    {
        $user = $request->user();
        if (! $delivery->isReceiver($user)) {
            abort(403, __('You do not have permission to choose a transporter.'));
        }

        $busy = Delivery::whereNotNull('transporter_id')
            ->where('id', '!=', $delivery->id)
            ->whereIn('status', ['accepted', 'in_transit'])
            ->pluck('transporter_id')
            ->all();

        $dispatch = $this->dispatch();
        $hasPickup = $delivery->pickup_latitude !== null && $delivery->pickup_longitude !== null;

        $rows = Transporter::query()
            ->where('is_active', true)
            ->when($busy, fn ($q) => $q->whereNotIn('id', $busy))
            ->get(['id', 'full_name', 'vehicle_type', 'plate_number', 'ratings', 'is_online', 'latitude', 'longitude', 'region'])
            ->map(function (Transporter $t) use ($delivery, $dispatch, $hasPickup) {
                $km = null;
                if ($hasPickup && $t->latitude !== null && $t->longitude !== null) {
                    $km = round($dispatch->distanceKm(
                        (float) $delivery->pickup_latitude,
                        (float) $delivery->pickup_longitude,
                        (float) $t->latitude,
                        (float) $t->longitude
                    ), 1);
                }

                return [
                    'id' => $t->id,
                    'full_name' => $t->full_name,
                    'vehicle_type' => $t->vehicle_type,
                    'plate_number' => $t->plate_number,
                    'rating' => $t->ratings !== null ? (float) $t->ratings : null,
                    'is_online' => (bool) $t->is_online,
                    'distance_km' => $km,
                ];
            })
            ->filter(fn ($row) => $row['distance_km'] === null || $row['distance_km'] <= DeliveryDispatchService::MAX_RADIUS_KM)
            ->sort(function ($a, $b) {
                // Online first, then nearest, then rating.
                if ($a['is_online'] !== $b['is_online']) {
                    return $a['is_online'] ? -1 : 1;
                }
                $da = $a['distance_km'] ?? PHP_FLOAT_MAX;
                $db = $b['distance_km'] ?? PHP_FLOAT_MAX;
                if ($da !== $db) {
                    return $da <=> $db;
                }

                return ($b['rating'] ?? 0) <=> ($a['rating'] ?? 0);
            })
            ->values();

        $suggestedId = $rows->first()['id'] ?? null;

        return response()->json([
            'data' => $rows->map(fn ($row) => $row + ['suggested' => $row['id'] === $suggestedId])->values(),
            'current_transporter_id' => $delivery->transporter_id,
            'selection_policy' => 'You choose the transporter. M-TAI only suggests; there is no hidden reassignment.',
        ]);
    }

    public function selectTransporter(Request $request, Delivery $delivery)
    {
        $user = $request->user();
        if (! $delivery->isReceiver($user)) {
            abort(403, __('You do not have permission to choose a transporter.'));
        }
        if ($delivery->status !== 'pending') {
            return response()->json(['message' => __('A transporter can only be chosen for a pending delivery.')], 422);
        }

        $validated = $request->validate([
            'transporter_id' => 'required|integer|exists:transporters,id',
        ]);

        $transporter = Transporter::findOrFail($validated['transporter_id']);
        if (! $transporter->is_active) {
            return response()->json(['message' => __('The transporter is not available right now.')], 422);
        }

        DB::transaction(function () use ($delivery, $transporter) {
            // An explicit choice replaces any pending offer; nothing hidden.
            $delivery->update([
                'transporter_id' => null,
                'offered_at' => null,
                'offer_expires_at' => null,
            ]);

            if (! $this->dispatch()->offer($delivery->fresh(), [], $transporter)) {
                $delivery->update([
                    'transporter_id' => $transporter->id,
                    'status' => 'pending',
                    'offered_at' => now(),
                    'offer_expires_at' => now()->addSeconds(DeliveryDispatchService::OFFER_SECONDS),
                ]);
            }

            $delivery->refresh()->update(['auto_dispatched' => false]);
        });

        return response()->json([
            'message' => __('Transporter chosen. Wait for them to accept.'),
            'delivery' => $this->loadRelations($delivery->fresh())->revealCompletionCodeFor($user),
        ]);
    }
}
