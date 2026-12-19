<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Business;
use App\Models\TrustedStockAccess;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * Create Order §9 — Trusted Customer Stock View. Not an admin mode: the
 * customer sees product names and In/Out of stock only. No quantities,
 * prices, costs, margins, taxes, warehouse data, other customers or edits.
 */
class TrustedStockController extends Controller
{
    private function authorizeOwner(Request $request, Business $business): void
    {
        abort_unless((int) $business->user_id === (int) $request->user()->id, 403);
    }

    public function index(Request $request, Business $business)
    {
        $this->authorizeOwner($request, $business);

        $rows = TrustedStockAccess::with('user:id,name,email,phone,user_code')
            ->where('business_id', $business->id)
            ->latest()
            ->get()
            ->map(fn (TrustedStockAccess $a) => [
                'id' => $a->id,
                'customer' => $a->user ? ['id' => $a->user->id, 'name' => $a->user->name, 'user_code' => $a->user->user_code] : null,
                'label' => $a->label,
                'expires_at' => $a->expires_at,
                'revoked_at' => $a->revoked_at,
                'last_used_at' => $a->last_used_at,
                'active' => $a->isActive(),
                'created_at' => $a->created_at,
            ]);

        return response()->json(['data' => $rows]);
    }

    public function store(Request $request, Business $business)
    {
        $this->authorizeOwner($request, $business);
        $validated = $request->validate([
            'customer' => 'required|string|max:255', // email, phone or customer ID (user_code)
            'label' => 'nullable|string|max:120',
            'expires_in_days' => 'nullable|integer|min:1|max:365',
        ]);

        $needle = trim($validated['customer']);
        $user = User::where('email', $needle)->orWhere('phone', $needle)->orWhere('user_code', $needle)->first();
        if (! $user) {
            return response()->json(['message' => __('No M-TAI account matches that email, phone or customer ID.')], 422);
        }
        if ((int) $user->id === (int) $business->user_id) {
            return response()->json(['message' => __('You already have full access to your own shop.')], 422);
        }

        // One active code per customer per store: issuing again replaces the old one.
        TrustedStockAccess::where('business_id', $business->id)->where('user_id', $user->id)
            ->whereNull('revoked_at')->update(['revoked_at' => now()]);

        $code = strtoupper(Str::random(4).'-'.Str::random(4));
        $access = TrustedStockAccess::create([
            'business_id' => $business->id,
            'user_id' => $user->id,
            'created_by' => $request->user()->id,
            'code_hash' => Hash::make($code),
            'label' => $validated['label'] ?? null,
            'expires_at' => isset($validated['expires_in_days']) ? now()->addDays($validated['expires_in_days']) : null,
        ]);
        AuditLog::log('trusted_stock_access_issued', $access, null, ['user_id' => $user->id, 'business_id' => $business->id]);

        return response()->json([
            'message' => __('Access code created. Share it only with :name; it works only for their account.', ['name' => $user->name]),
            'code' => $code, // shown once
            'access' => ['id' => $access->id, 'customer' => ['id' => $user->id, 'name' => $user->name], 'expires_at' => $access->expires_at],
        ], 201);
    }

    public function revoke(Request $request, Business $business, TrustedStockAccess $access)
    {
        $this->authorizeOwner($request, $business);
        abort_unless((int) $access->business_id === (int) $business->id, 404);
        if (! $access->revoked_at) {
            $access->update(['revoked_at' => now()]);
            AuditLog::log('trusted_stock_access_revoked', $access, null, ['user_id' => $access->user_id]);
        }

        return response()->json(['message' => __('Access revoked.')]);
    }

    /** Customer: unlock the read-only availability list with the code issued to them. */
    public function view(Request $request, Business $business)
    {
        $validated = $request->validate(['code' => 'required|string|max:32']);
        $user = $request->user();
        $code = strtoupper(trim($validated['code']));

        $access = TrustedStockAccess::where('business_id', $business->id)
            ->where('user_id', $user->id)
            ->whereNull('revoked_at')
            ->latest()
            ->get()
            ->first(fn (TrustedStockAccess $a) => $a->isActive() && Hash::check($code, $a->code_hash));

        if (! $access) {
            AuditLog::log('trusted_stock_access_denied', $business, null, ['user_id' => $user->id]);

            return response()->json(['message' => __('This access code is not valid for your account.')], 422);
        }

        $access->forceFill(['last_used_at' => now()])->saveQuietly();
        AuditLog::log('trusted_stock_access_used', $access, null, ['user_id' => $user->id]);

        $items = $business->products()
            ->where('is_published', true)
            ->where('is_draft', false)
            ->where('is_discontinued', false)
            ->orderBy('name')
            ->get(['id', 'name', 'unit', 'quantity'])
            ->map(fn ($p) => [
                'id' => $p->id,
                'name' => $p->name,
                'unit' => $p->unit,
                'status' => (int) $p->quantity > 0 ? 'in_stock' : 'out_of_stock',
            ]);

        return response()->json([
            'business' => ['id' => $business->id, 'name' => $business->business_name],
            'read_only' => true,
            'items' => $items,
        ]);
    }
}
