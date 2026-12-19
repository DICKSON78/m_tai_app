<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Delivery;
use App\Models\DeliveryFeeEvent;
use App\Models\DeliveryIncident;
use App\Models\Order;
use App\Models\User;
use App\Services\CargoShiftingService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

/**
 * Transport spec §3–10 (D-11, D-12): manual incident records with an
 * append-only history. Nothing here shifts cargo, assigns fault or deducts
 * money automatically; every decision is an explicit reviewer action.
 */
class IncidentController extends Controller
{
    private const LEGACY_TYPES = ['damage' => 'other', 'delay' => 'other', 'loss' => 'other', 'lost' => 'other', 'other_incident' => 'other'];

    // ---------------------------------------------------------------------
    // Reporting
    // ---------------------------------------------------------------------

    /** A delivery party (receiver side or the assigned transporter) reports. */
    public function storeForDelivery(Request $request, Delivery $delivery)
    {
        $user = $request->user();
        if (! $this->isDeliveryParty($user, $delivery)) {
            abort(403, 'Huna ruhusa ya kuripoti tukio kwa usafirishaji huu.');
        }

        return $this->createIncident($request, $delivery);
    }

    /**
     * Any signed-in M TAI user with relevant information (witness) reports
     * against a delivery reference. They do not gain access to the delivery.
     */
    public function store(Request $request)
    {
        $request->validate(['delivery_reference' => 'required|string|max:50']);

        $reference = trim((string) $request->input('delivery_reference'));
        $delivery = null;
        if (ctype_digit($reference)) {
            $delivery = Delivery::find((int) $reference);
        }
        if (! $delivery) {
            $orderId = Order::where('transaction_code', $reference)->value('id');
            if ($orderId) {
                $delivery = Delivery::where('order_id', $orderId)->latest('id')->first();
            }
        }
        if (! $delivery) {
            return response()->json(['message' => 'Usafirishaji wenye kumbukumbu hiyo haukupatikana.'], 422);
        }

        return $this->createIncident($request, $delivery);
    }

    private function createIncident(Request $request, Delivery $delivery)
    {
        $user = $request->user();

        $type = (string) $request->input('incident_type');
        if (isset(self::LEGACY_TYPES[$type])) {
            $request->merge(['incident_type' => self::LEGACY_TYPES[$type]]);
        }

        $validated = $request->validate([
            'incident_type' => ['required', Rule::in(DeliveryIncident::TYPES)],
            'description' => 'required_if:incident_type,other|nullable|string|max:2000',
            'vehicle_condition_percent' => ['nullable', 'integer', Rule::in(DeliveryIncident::VEHICLE_CONDITIONS)],
            'cargo_condition_percent' => ['nullable', 'integer', Rule::in(DeliveryIncident::CARGO_DAMAGE)],
            'cargo_status' => ['nullable', Rule::in(DeliveryIncident::CARGO_STATUSES)],
            'vehicle_identifier' => 'nullable|string|max:50',
            'location' => 'required_without_all:latitude,longitude|nullable|string|max:255',
            'latitude' => 'nullable|numeric|between:-90,90|required_with:longitude',
            'longitude' => 'nullable|numeric|between:-180,180|required_with:latitude',
            'police_reference' => 'nullable|string|max:100',
            'insurer_reference' => 'nullable|string|max:100',
            'evidence' => 'nullable|array|max:10',
            'evidence.*' => 'file|mimes:jpg,jpeg,png,webp,heic,pdf|max:5120',
        ]);

        $vehicle = $validated['vehicle_identifier'] ?? null;
        if (! $vehicle && $delivery->isAssignedTransporter($user)) {
            $vehicle = $user->transporter->plate_number;
        }

        $incident = DB::transaction(function () use ($validated, $delivery, $user, $vehicle, $request) {
            $incident = $delivery->incidents()->create([
                'reported_by' => $user->id,
                'reporter_role' => $this->reporterRole($user, $delivery),
                'incident_type' => $validated['incident_type'],
                'status' => 'submitted',
                'vehicle_condition_percent' => $validated['vehicle_condition_percent'] ?? null,
                'cargo_condition_percent' => $validated['cargo_condition_percent'] ?? null,
                'cargo_status' => $validated['cargo_status'] ?? 'unknown',
                'vehicle_identifier' => $vehicle,
                'description' => $validated['description'] ?? null,
                'location' => $validated['location'] ?? null,
                'latitude' => $validated['latitude'] ?? null,
                'longitude' => $validated['longitude'] ?? null,
                'police_reference' => $validated['police_reference'] ?? null,
                'insurer_reference' => $validated['insurer_reference'] ?? null,
            ]);

            $incident->logUpdate($user, 'submitted', [], ['status' => 'submitted'], 'Initial report (not a final assessment).');
            $this->storeEvidence($request, $incident, $user);

            return $incident;
        });

        return response()->json([
            'message' => __('Incident report received. No automatic action has been taken.'),
            'incident' => $this->present($incident->fresh(), $user),
        ], 201);
    }

    // ---------------------------------------------------------------------
    // Reading
    // ---------------------------------------------------------------------

    public function indexForDelivery(Request $request, Delivery $delivery)
    {
        $user = $request->user();
        if (! $this->isDeliveryParty($user, $delivery)) {
            abort(403, __('You do not have permission to view this delivery.'));
        }

        $incidents = $delivery->incidents()->latest()->get()->map(fn ($i) => $this->present($i, $user));

        return response()->json(['data' => $incidents]);
    }

    /** My Reports (Transport spec §3, §9). */
    public function mine(Request $request)
    {
        $incidents = DeliveryIncident::where('reported_by', $request->user()->id)
            ->with('delivery:id,pickup_location,destination,status,leg_number')
            ->withCount('evidence')
            ->latest()
            ->paginate(20);

        $incidents->getCollection()->transform(fn ($i) => $this->summary($i));

        return response()->json($incidents);
    }

    public function show(Request $request, DeliveryIncident $incident)
    {
        $user = $request->user();
        $this->authorizeView($user, $incident);

        return response()->json(['data' => $this->present($incident, $user, true)]);
    }

    // ---------------------------------------------------------------------
    // Reporter / party follow-ups
    // ---------------------------------------------------------------------

    /** Reporter adds information (e.g. after `more_info_required`) and evidence. */
    public function respond(Request $request, DeliveryIncident $incident)
    {
        $user = $request->user();
        if ((int) $incident->reported_by !== (int) $user->id) {
            abort(403, 'Aliyeripoti tu anaweza kuongeza taarifa.');
        }
        if ($incident->status === 'resolved') {
            return response()->json(['message' => __('This incident is already closed.')], 422);
        }

        $validated = $request->validate([
            'note' => 'required_without:evidence|nullable|string|max:2000',
            'cargo_status' => ['nullable', Rule::in(DeliveryIncident::CARGO_STATUSES)],
            'cargo_condition_percent' => ['nullable', 'integer', Rule::in(DeliveryIncident::CARGO_DAMAGE)],
            'evidence' => 'nullable|array|max:10',
            'evidence.*' => 'file|mimes:jpg,jpeg,png,webp,heic,pdf|max:5120',
        ]);

        DB::transaction(function () use ($incident, $validated, $user, $request) {
            $old = [];
            $new = [];
            foreach (['cargo_status', 'cargo_condition_percent'] as $field) {
                if (array_key_exists($field, $validated) && $validated[$field] !== null && $validated[$field] != $incident->{$field}) {
                    $old[$field] = $incident->{$field};
                    $new[$field] = $validated[$field];
                }
            }
            if ($incident->status === 'more_info_required') {
                $old['status'] = 'more_info_required';
                $new['status'] = 'under_review';
            }
            if ($new) {
                $incident->update($new);
            }
            $incident->logUpdate($user, 'reporter_response', $old, $new, $validated['note'] ?? null);
            $this->storeEvidence($request, $incident, $user);
        });

        return response()->json([
            'message' => 'Taarifa zimeongezwa kwenye ripoti.',
            'data' => $this->present($incident->fresh(), $user, true),
        ]);
    }

    /** Any delivery party may dispute the assessment, cargo condition, cost or responsibility. */
    public function dispute(Request $request, DeliveryIncident $incident)
    {
        $user = $request->user();
        $delivery = $incident->delivery;
        $isParty = $delivery && ($this->isDeliveryParty($user, $delivery) || $this->wasTransporterOnChain($user, $delivery));
        if (! $isParty && (int) $incident->reported_by !== (int) $user->id) {
            abort(403, 'Huna ruhusa ya kupinga tukio hili.');
        }

        $validated = $request->validate([
            'reason' => 'required|string|max:2000',
            'subject' => 'required|in:assessment,cargo_condition,cost,responsibility',
        ]);

        DB::transaction(function () use ($incident, $validated, $user) {
            $old = $incident->status;
            $incident->update(['status' => 'disputed']);
            $incident->logUpdate($user, 'disputed', ['status' => $old], ['status' => 'disputed', 'subject' => $validated['subject']], $validated['reason']);

            if (in_array($validated['subject'], ['cost', 'responsibility'], true)) {
                DeliveryFeeEvent::create([
                    'delivery_id' => $incident->delivery_id,
                    'incident_id' => $incident->id,
                    'type' => 'disputed',
                    'actor_id' => $user->id,
                    'reason' => $validated['reason'],
                    'meta' => ['subject' => $validated['subject']],
                    'created_at' => now(),
                ]);
            }
        });

        return response()->json([
            'message' => 'Pingamizi limerekodiwa na litapitiwa.',
            'data' => $this->present($incident->fresh(), $user, true),
        ]);
    }

    // ---------------------------------------------------------------------
    // Second transporter / loading cost
    // ---------------------------------------------------------------------

    /** Second-leg transporter records cargo condition on receipt and shifting cost. */
    public function handoverReport(Request $request, Delivery $delivery)
    {
        $user = $request->user();
        if (! $delivery->isAssignedTransporter($user)) {
            abort(403, 'Msafirishaji wa leg hii tu anaweza kuwasilisha ripoti ya makabidhiano.');
        }
        if (! $delivery->incident_id || ! $delivery->parent_delivery_id) {
            return response()->json(['message' => __('A handover report is only for a leg created by cargo shifting.')], 422);
        }
        if (! in_array($delivery->status, ['accepted', 'in_transit'], true)) {
            return response()->json(['message' => __('Accept the job before submitting a handover report.')], 422);
        }

        $validated = $request->validate([
            'cargo_condition_percent' => ['required', 'integer', Rule::in(DeliveryIncident::CARGO_DAMAGE)],
            'cargo_status' => ['required', Rule::in(DeliveryIncident::CARGO_STATUSES)],
            'notes' => 'nullable|string|max:2000',
            'shifting_fee' => 'nullable|numeric|min:0|max:100000000',
            'evidence' => 'nullable|array|max:10',
            'evidence.*' => 'file|mimes:jpg,jpeg,png,webp,heic,pdf|max:5120',
        ]);

        $incident = DeliveryIncident::findOrFail($delivery->incident_id);

        DB::transaction(function () use ($incident, $delivery, $validated, $user, $request) {
            $incident->logUpdate($user, 'handover_report', [], [
                'leg_id' => $delivery->id,
                'cargo_condition_percent' => (int) $validated['cargo_condition_percent'],
                'cargo_status' => $validated['cargo_status'],
                'shifting_fee_reported' => $validated['shifting_fee'] ?? null,
            ], $validated['notes'] ?? null);

            if (isset($validated['shifting_fee'])) {
                DeliveryFeeEvent::create([
                    'delivery_id' => $delivery->id,
                    'incident_id' => $incident->id,
                    'type' => 'shifting_fee_reported',
                    'amount' => $validated['shifting_fee'],
                    'actor_id' => $user->id,
                    'reason' => $validated['notes'] ?? null,
                    'created_at' => now(),
                ]);
            }

            $this->storeEvidence($request, $incident, $user);
        });

        return response()->json([
            'message' => __('Handover report received. The fee is awaiting M TAI review.'),
        ], 201);
    }

    /** The assigned transporter records the initial loading cost for customer verification. */
    public function reportLoadingCost(Request $request, Delivery $delivery)
    {
        $user = $request->user();
        if (! $delivery->isAssignedTransporter($user) && $user->role !== 'admin') {
            abort(403);
        }
        if ($delivery->loading_cost_verified_at) {
            return response()->json(['message' => __('The loading cost has already been confirmed by the customer.')], 422);
        }

        $validated = $request->validate(['amount' => 'required|numeric|min:0|max:100000000', 'note' => 'nullable|string|max:500']);

        DB::transaction(function () use ($delivery, $validated, $user) {
            $delivery->update([
                'loading_cost' => $validated['amount'],
                'loading_cost_disputed' => false,
                'loading_cost_dispute_reason' => null,
            ]);
            DeliveryFeeEvent::create([
                'delivery_id' => $delivery->id,
                'type' => 'payment_adjustment',
                'amount' => $validated['amount'],
                'actor_id' => $user->id,
                'reason' => $validated['note'] ?? 'Initial loading cost reported',
                'meta' => ['kind' => 'loading_cost_reported'],
                'created_at' => now(),
            ]);
        });

        return response()->json(['message' => __('Loading cost submitted. Awaiting customer confirmation.'), 'delivery' => $delivery->fresh()]);
    }

    public function verifyLoadingCost(Request $request, Delivery $delivery)
    {
        return $this->decideLoadingCost($request, $delivery, true);
    }

    public function disputeLoadingCost(Request $request, Delivery $delivery)
    {
        return $this->decideLoadingCost($request, $delivery, false);
    }

    private function decideLoadingCost(Request $request, Delivery $delivery, bool $verify)
    {
        $user = $request->user();
        if (! $delivery->isReceiver($user)) {
            abort(403, __('Only the customer/receiver can confirm the loading cost.'));
        }
        if ($delivery->loading_cost === null) {
            return response()->json(['message' => __('No loading cost has been submitted.')], 422);
        }
        if ($delivery->loading_cost_verified_at) {
            return response()->json(['message' => __('This cost has already been confirmed.')], 422);
        }

        $validated = $request->validate([
            'reason' => ($verify ? 'nullable' : 'required').'|string|max:1000',
        ]);

        DB::transaction(function () use ($delivery, $user, $verify, $validated) {
            $delivery->update($verify
                ? ['loading_cost_verified_by' => $user->id, 'loading_cost_verified_at' => now(), 'loading_cost_disputed' => false]
                : ['loading_cost_disputed' => true, 'loading_cost_dispute_reason' => $validated['reason']]);

            DeliveryFeeEvent::create([
                'delivery_id' => $delivery->id,
                'type' => $verify ? 'loading_cost_verified' : 'loading_cost_disputed',
                'amount' => $delivery->loading_cost,
                'actor_id' => $user->id,
                'reason' => $validated['reason'] ?? null,
                'created_at' => now(),
            ]);
        });

        return response()->json([
            'message' => $verify ? __('Loading cost confirmed.') : __('Your dispute of the loading cost has been recorded.'),
            'delivery' => $delivery->fresh(),
        ]);
    }

    /** Linked legs, incidents, fee events and completion events (Transport spec §8). */
    public function chain(Request $request, Delivery $delivery, CargoShiftingService $shifting)
    {
        $user = $request->user();
        $legs = $shifting->chainFor($delivery);

        $isReceiverOrAdmin = $delivery->isReceiver($user);
        $ownLeg = $legs->first(fn (Delivery $leg) => $leg->isAssignedTransporter($user));
        if (! $isReceiverOrAdmin && ! $ownLeg) {
            abort(403, __('You do not have permission to view this history.'));
        }

        // Spec §10: a transporter sees only what they need for their own leg.
        $visibleLegs = $isReceiverOrAdmin ? $legs : collect([$ownLeg]);
        $legIds = $visibleLegs->pluck('id');

        $legs = $visibleLegs->map(fn (Delivery $leg) => [
            'id' => $leg->id,
            'leg_number' => $leg->leg_number,
            'parent_delivery_id' => $leg->parent_delivery_id,
            'incident_id' => $leg->incident_id,
            'status' => $leg->status,
            'pickup_location' => $leg->pickup_location,
            'destination' => $leg->destination,
            'offered_price' => $leg->offered_price,
            'transporter' => $leg->transporter ? ['id' => $leg->transporter->id, 'full_name' => $leg->transporter->full_name] : null,
            'accepted_at' => $leg->accepted_at,
            'transferred_at' => $leg->transferred_at,
            'completion_code_used_at' => $leg->completion_code_used_at,
            'loading_cost' => $leg->loading_cost,
            'loading_cost_verified_at' => $leg->loading_cost_verified_at,
            'loading_cost_disputed' => $leg->loading_cost_disputed,
            'created_at' => $leg->created_at,
        ])->values();

        $incidents = DeliveryIncident::whereIn('delivery_id', $legIds)
            ->orWhereIn('id', $visibleLegs->pluck('incident_id')->filter())
            ->latest()
            ->get()
            ->map(fn ($i) => $this->summary($i));

        $fees = $isReceiverOrAdmin
            ? DeliveryFeeEvent::whereIn('delivery_id', $legIds)->with('actor:id,name,role')->orderBy('id')->get()
            : DeliveryFeeEvent::where('delivery_id', $ownLeg->id)->where('actor_id', $user->id)->orderBy('id')->get();

        return response()->json(['legs' => $legs, 'incidents' => $incidents, 'fee_events' => $fees]);
    }

    // ---------------------------------------------------------------------
    // Admin / authorised reviewer
    // ---------------------------------------------------------------------

    public function adminIndex(Request $request)
    {
        $query = DeliveryIncident::with(['delivery:id,business_id,pickup_location,destination,status,leg_number', 'reporter:id,name,role'])
            ->withCount('evidence');

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }
        if ($request->filled('type')) {
            $query->where('incident_type', $request->input('type'));
        }
        if ($request->filled('search')) {
            $s = $request->input('search');
            $query->where(fn ($q) => $q->where('reference_no', 'like', "%{$s}%")
                ->orWhere('location', 'like', "%{$s}%")
                ->orWhere('vehicle_identifier', 'like', "%{$s}%"));
        }

        return response()->json($query->latest()->paginate(20));
    }

    public function adminShow(Request $request, DeliveryIncident $incident, CargoShiftingService $shifting)
    {
        $legs = $incident->delivery ? $shifting->chainFor($incident->delivery)->map(fn (Delivery $leg) => $leg->load('transporter:id,full_name,phone,plate_number')) : collect();

        return response()->json([
            'data' => $this->present($incident, $request->user(), true),
            'legs' => $legs->values(),
            'fee_events' => DeliveryFeeEvent::whereIn('delivery_id', $legs->pluck('id'))->with('actor:id,name,role')->orderBy('id')->get(),
        ]);
    }

    public function review(Request $request, DeliveryIncident $incident)
    {
        $validated = $request->validate([
            'status' => ['required', Rule::in(DeliveryIncident::REVIEW_STATUSES)],
            'note' => 'required_unless:status,under_review|nullable|string|max:2000',
        ]);

        $from = $incident->status;
        $to = $validated['status'];
        if ($from === 'resolved') {
            return response()->json(['message' => 'Tukio lililofungwa haliwezi kubadilishwa.'], 422);
        }
        if ($from === 'in_progress' && ! in_array($to, ['resolved', 'under_review'], true)) {
            return response()->json(['message' => __('A new leg has already been created; the incident can only be closed or reviewed.')], 422);
        }

        $user = $request->user();
        DB::transaction(function () use ($incident, $validated, $user, $from, $to) {
            $changes = ['status' => $to, 'reviewed_by' => $user->id, 'reviewed_at' => now()];
            if ($to === 'resolved') {
                $changes['resolution_notes'] = $validated['note'];
            }
            $incident->update($changes);
            $incident->logUpdate($user, 'review', ['status' => $from], ['status' => $to], $validated['note'] ?? null);
        });

        if ($incident->reporter && $incident->reporter->id !== $user->id) {
            $this->notify($incident->reporter, 'Incident '.$incident->reference_no.' updated', 'Status: '.str_replace('_', ' ', $to));
        }

        return response()->json(['message' => __('Assessment saved.'), 'data' => $this->present($incident->fresh(), $user, true)]);
    }

    /** Create the linked next leg after shifting was approved. */
    public function shift(Request $request, DeliveryIncident $incident, CargoShiftingService $shifting)
    {
        $validated = $request->validate([
            'pickup_location' => 'nullable|string|max:500',
            'offered_price' => 'nullable|numeric|min:0',
            'note' => 'required|string|max:2000',
        ]);

        $leg = $shifting->createNextLeg($incident, $request->user(), $validated);

        return response()->json([
            'message' => __('A new delivery leg has been created and linked to the order and incident.'),
            'leg' => $leg,
        ], 201);
    }

    /** Assess / approve / reject a shifting fee. Each decision is a separate event. */
    public function fees(Request $request, DeliveryIncident $incident)
    {
        $validated = $request->validate([
            'decision' => 'required|in:assessed,approved,rejected',
            'amount' => 'required_unless:decision,rejected|nullable|numeric|min:0|max:100000000',
            'delivery_id' => 'nullable|integer',
            'reason' => 'required|string|max:2000',
        ]);

        if ($validated['decision'] === 'approved' && $incident->status === 'disputed') {
            return response()->json(['message' => __('The incident is disputed. Review it (under review) before approving the fee.')], 422);
        }

        $legId = $validated['delivery_id'] ?? $incident->shiftedLegs()->latest('id')->value('id') ?? $incident->delivery_id;
        $allowedLegIds = $incident->shiftedLegs()->pluck('id')->push($incident->delivery_id);
        if (! $allowedLegIds->contains($legId)) {
            return response()->json(['message' => __('That leg is not linked to this incident.')], 422);
        }

        $event = DB::transaction(function () use ($incident, $validated, $legId, $request) {
            $event = DeliveryFeeEvent::create([
                'delivery_id' => $legId,
                'incident_id' => $incident->id,
                'type' => 'shifting_fee_'.$validated['decision'],
                'amount' => $validated['amount'] ?? null,
                'actor_id' => $request->user()->id,
                'reason' => $validated['reason'],
                'created_at' => now(),
            ]);
            $incident->logUpdate($request->user(), 'fee_'.$validated['decision'], [], [
                'amount' => $validated['amount'] ?? null,
                'delivery_id' => $legId,
            ], $validated['reason']);

            return $event;
        });

        return response()->json(['message' => 'Uamuzi wa ada umerekodiwa.', 'event' => $event], 201);
    }

    /**
     * Record the responsibility decision. A deduction from the first
     * transporter is only recorded when they were found responsible and it
     * does not exceed approved fees; no payment is moved automatically.
     */
    public function responsibility(Request $request, DeliveryIncident $incident)
    {
        $validated = $request->validate([
            'responsible_party' => ['required', Rule::in(DeliveryIncident::RESPONSIBLE_PARTIES)],
            'reason' => 'required|string|max:2000',
            'deduction_amount' => 'nullable|numeric|min:0|max:100000000',
        ]);

        if ($incident->status === 'disputed') {
            return response()->json(['message' => __('The incident is disputed. Review it before deciding responsibility.')], 422);
        }

        $deduction = (float) ($validated['deduction_amount'] ?? 0);
        if ($deduction > 0) {
            if ($validated['responsible_party'] !== 'first_transporter') {
                return response()->json(['message' => __('A deduction can only be recorded for the original transporter found responsible.')], 422);
            }
            $approved = (float) DeliveryFeeEvent::where('incident_id', $incident->id)->where('type', 'shifting_fee_approved')->sum('amount');
            if ($approved <= 0 || $deduction > $approved) {
                return response()->json(['message' => 'Makato hayawezi kuzidi ada zilizoidhinishwa.'], 422);
            }
        }

        $user = $request->user();
        DB::transaction(function () use ($incident, $validated, $deduction, $user) {
            $old = ['responsible_party' => $incident->responsible_party];
            $incident->update([
                'responsible_party' => $validated['responsible_party'],
                'responsibility_reason' => $validated['reason'],
            ]);
            $incident->logUpdate($user, 'responsibility', $old, ['responsible_party' => $validated['responsible_party']], $validated['reason']);

            if ($deduction > 0) {
                DeliveryFeeEvent::create([
                    'delivery_id' => $incident->delivery_id,
                    'incident_id' => $incident->id,
                    'type' => 'deduction_approved',
                    'amount' => $deduction,
                    'actor_id' => $user->id,
                    'responsible_party' => 'first_transporter',
                    'reason' => $validated['reason'],
                    'created_at' => now(),
                ]);
            }
        });

        return response()->json(['message' => 'Uamuzi wa uwajibikaji umerekodiwa.', 'data' => $this->present($incident->fresh(), $user, true)]);
    }

    // ---------------------------------------------------------------------
    // Helpers
    // ---------------------------------------------------------------------

    private function isDeliveryParty(User $user, Delivery $delivery): bool
    {
        return $delivery->isReceiver($user) || $delivery->isAssignedTransporter($user);
    }

    /** First-leg transporters keep access to incidents on legs they no longer hold. */
    private function wasTransporterOnChain(User $user, Delivery $delivery): bool
    {
        if (! $user->transporter) {
            return false;
        }
        $chain = app(CargoShiftingService::class)->chainFor($delivery);

        return $chain->contains(fn (Delivery $leg) => (int) $leg->transporter_id === (int) $user->transporter->id);
    }

    private function authorizeView(User $user, DeliveryIncident $incident): void
    {
        if ($user->role === 'admin' || (int) $incident->reported_by === (int) $user->id) {
            return;
        }
        $delivery = $incident->delivery;
        if ($delivery && ($this->isDeliveryParty($user, $delivery) || $this->wasTransporterOnChain($user, $delivery))) {
            return;
        }
        abort(403, 'Huna ruhusa ya kuona tukio hili.');
    }

    private function reporterRole(User $user, Delivery $delivery): string
    {
        if ($delivery->isAssignedTransporter($user)) {
            return 'transporter';
        }
        if ($user->role === 'admin') {
            return 'admin';
        }
        if ($delivery->customerUserId() === (int) $user->id) {
            return 'customer';
        }
        if ($user->businesses()->whereKey($delivery->business_id)->exists()) {
            return 'shop';
        }

        return 'witness';
    }

    private function storeEvidence(Request $request, DeliveryIncident $incident, User $user): void
    {
        foreach ((array) $request->file('evidence', []) as $file) {
            if (! $file || ! $file->isValid()) {
                continue;
            }
            $path = Storage::disk('public')->putFile('incident-evidence/'.$incident->id, $file);
            $incident->evidence()->create([
                'uploaded_by' => $user->id,
                'path' => $path,
                'original_name' => mb_substr((string) $file->getClientOriginalName(), 0, 255),
                'mime_type' => $file->getClientMimeType(),
                'uploaded_at' => now(),
            ]);
            $incident->logUpdate($user, 'evidence_added', [], ['path' => $path]);
        }
    }

    private function summary(DeliveryIncident $incident): array
    {
        $latest = $incident->updates()->latest('id')->first();

        return [
            'id' => $incident->id,
            'reference_no' => $incident->reference_no,
            'delivery_id' => $incident->delivery_id,
            'incident_type' => $incident->incident_type,
            'status' => $incident->status,
            'cargo_status' => $incident->cargo_status,
            'location' => $incident->location,
            'created_at' => $incident->created_at,
            'latest_update' => $latest ? [
                'action' => $latest->action,
                'note' => $latest->note,
                'created_at' => $latest->created_at,
            ] : null,
            'delivery' => $incident->relationLoaded('delivery') && $incident->delivery ? [
                'id' => $incident->delivery->id,
                'pickup_location' => $incident->delivery->pickup_location,
                'destination' => $incident->delivery->destination,
                'status' => $incident->delivery->status,
                'leg_number' => $incident->delivery->leg_number,
            ] : null,
        ];
    }

    private function present(DeliveryIncident $incident, User $viewer, bool $withHistory = false): array
    {
        $incident->loadMissing(['reporter:id,name,role', 'reviewer:id,name,role', 'evidence']);
        $data = $incident->toArray();

        // Witnesses who are not parties see only their own report.
        $isAdmin = $viewer->role === 'admin';
        $data['can_respond'] = (int) $incident->reported_by === (int) $viewer->id && $incident->status !== 'resolved';
        $data['is_admin_view'] = $isAdmin;

        if ($withHistory) {
            $data['updates'] = $incident->updates()->with('user:id,name,role')->get()->map(fn ($u) => [
                'id' => $u->id,
                'action' => $u->action,
                'old_values' => $u->old_values,
                'new_values' => $u->new_values,
                'note' => $u->note,
                'user' => $u->user ? ['id' => $u->user->id, 'name' => $u->user->name, 'role' => $u->user->role] : null,
                'created_at' => $u->created_at,
            ]);
        }

        return $data;
    }

    private function notify(User $user, string $title, string $body): void
    {
        try {
            \App\Models\UserNotification::create([
                'user_id' => $user->id,
                'title' => $title,
                'message' => $body,
                'type' => 'incident_update',
            ]);
        } catch (\Throwable) {
            // Notification is best-effort; the incident record is the source of truth.
        }
    }
}
