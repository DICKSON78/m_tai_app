<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Du4meRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class Du4meController extends Controller
{
    public function index(Request $request)
    {
        $requests = Du4meRequest::with('business:id,business_name')
            ->where('user_id', $request->user()->id)
            ->latest()
            ->paginate(20);

        return response()->json($requests);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'title' => 'required|string|max:255',
            'description' => 'nullable|string|max:2000',
            'business_id' => 'nullable|exists:businesses,id',
            'attachment' => 'nullable|file|mimes:pdf,jpg,jpeg,png,csv,txt|max:5120', // D-14 attachment-only
            'recorded_reference' => 'nullable|string|max:100', // D-15
        ]);

        $path = null;
        if ($request->hasFile('attachment')) {
            $path = $request->file('attachment')->store('du4me-attachments', 'public');
        }

        $du4me = Du4meRequest::create([
            'user_id' => $request->user()->id,
            'business_id' => $validated['business_id'] ?? null,
            'title' => $validated['title'],
            'description' => $validated['description'] ?? null,
            'attachment_path' => $path,
            'recorded_reference' => $validated['recorded_reference'] ?? null,
            'status' => 'requested',
        ]);

        return response()->json(['message' => 'Du4Me request created.', 'data' => $du4me], 201);
    }

    public function show(Request $request, Du4meRequest $du4me)
    {
        $this->authorizeRequesterOrOwner($request, $du4me);
        return response()->json($du4me->load('business:id,business_name', 'assignee:id,name'));
    }

    public function confirm(Request $request, Du4meRequest $du4me)
    {
        if ($du4me->user_id !== $request->user()->id) {
            abort(403, 'Only the requester can confirm receipt.');
        }
        if (in_array($du4me->status, ['cancelled', 'confirmed'], true)) {
            return response()->json(['message' => 'Request is already closed.'], 422);
        }
        // D-13: closes on receiver confirmation
        $du4me->update([
            'status' => 'confirmed',
            'receiver_confirmed_at' => now(),
        ]);

        return response()->json(['message' => 'Du4Me request confirmed and closed.', 'data' => $du4me->fresh()]);
    }

    public function cancel(Request $request, Du4meRequest $du4me)
    {
        if ($du4me->user_id !== $request->user()->id) {
            abort(403);
        }
        if ($du4me->status === 'confirmed') {
            return response()->json(['message' => 'Confirmed request cannot be cancelled.'], 422);
        }
        $du4me->update(['status' => 'cancelled']);
        return response()->json(['message' => 'Du4Me request cancelled.', 'data' => $du4me->fresh()]);
    }

    // Owner side
    public function ownerIndex(Request $request)
    {
        $businessIds = $request->user()->businesses()->pluck('id');
        $requests = Du4meRequest::with('user:id,name', 'business:id,business_name')
            ->where(function ($q) use ($businessIds, $request) {
                $q->whereIn('business_id', $businessIds)
                  ->orWhere('assigned_to', $request->user()->id);
            })
            ->latest()
            ->paginate(20);
        return response()->json($requests);
    }

    public function updateStatus(Request $request, Du4meRequest $du4me)
    {
        $this->authorizeOwnerSide($request, $du4me);
        $validated = $request->validate([
            'status' => 'required|in:requested,purchased,ready,delivered,cancelled',
            'notes' => 'nullable|string|max:2000',
            'recorded_reference' => 'nullable|string|max:100',
        ]);
        if ($du4me->status === 'confirmed') {
            return response()->json(['message' => 'Confirmed request is closed.'], 422);
        }
        // D-13: owner cannot mark confirmed; only receiver confirms.
        $du4me->update($validated);
        return response()->json(['message' => 'Du4Me request updated.', 'data' => $du4me->fresh()]);
    }

    private function authorizeRequesterOrOwner(Request $request, Du4meRequest $du4me): void
    {
        $user = $request->user();
        if ($du4me->user_id === $user->id) return;
        if ($user->role === 'admin') return;
        $owns = $du4me->business_id && $user->businesses()->where('id', $du4me->business_id)->exists();
        if ($owns || $du4me->assigned_to === $user->id) return;
        abort(403);
    }

    private function authorizeOwnerSide(Request $request, Du4meRequest $du4me): void
    {
        $user = $request->user();
        $owns = $du4me->business_id && $user->businesses()->where('id', $du4me->business_id)->exists();
        if ($user->role === 'admin' || $owns || $du4me->assigned_to === $user->id) return;
        abort(403);
    }
}
