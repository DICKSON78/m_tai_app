<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Business;
use App\Models\Product;
use App\Models\SavedOrder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Create Order §7: Saved Orders are per customer + per store, editable and
 * reusable, and kept separate from submitted transaction history. A product
 * that is later hidden stays in the master template but is excluded from
 * the order that can be submitted.
 */
class SavedOrderController extends Controller
{
    public function index(Request $request, Business $business)
    {
        $lists = SavedOrder::where('user_id', $request->user()->id)
            ->where('business_id', $business->id)
            ->withCount('items')
            ->latest('updated_at')
            ->get(['id', 'name', 'business_id', 'created_at', 'updated_at']);

        return response()->json(['data' => $lists]);
    }

    public function store(Request $request, Business $business)
    {
        $validated = $this->validateList($request);
        $this->assertStoreProducts($business, $validated['items']);

        $saved = DB::transaction(function () use ($request, $business, $validated) {
            $saved = SavedOrder::create([
                'user_id' => $request->user()->id,
                'business_id' => $business->id,
                'name' => $validated['name'],
            ]);
            $this->writeItems($saved, $validated['items']);

            return $saved;
        });

        return response()->json(['message' => 'Orodha imehifadhiwa.', 'data' => $this->present($saved->fresh())], 201);
    }

    public function show(Request $request, SavedOrder $savedOrder)
    {
        $this->authorizeOwner($request, $savedOrder);

        return response()->json(['data' => $this->present($savedOrder)]);
    }

    /** Save Changes: replace the template with the edited working copy. */
    public function update(Request $request, SavedOrder $savedOrder)
    {
        $this->authorizeOwner($request, $savedOrder);
        $validated = $this->validateList($request, true);

        DB::transaction(function () use ($savedOrder, $validated) {
            if (isset($validated['name'])) {
                $savedOrder->update(['name' => $validated['name']]);
            }
            if (array_key_exists('items', $validated)) {
                $this->assertStoreProducts($savedOrder->business, $validated['items'], $savedOrder);
                $savedOrder->items()->delete();
                $this->writeItems($savedOrder, $validated['items']);
                $savedOrder->touch();
            }
        });

        return response()->json(['message' => 'Mabadiliko yamehifadhiwa.', 'data' => $this->present($savedOrder->fresh())]);
    }

    public function destroy(Request $request, SavedOrder $savedOrder)
    {
        $this->authorizeOwner($request, $savedOrder);
        $savedOrder->delete();

        return response()->json(['message' => 'Orodha imefutwa.']);
    }

    private function validateList(Request $request, bool $partial = false): array
    {
        $req = $partial ? 'sometimes' : 'required';

        return $request->validate([
            'name' => "{$req}|string|max:120",
            'items' => "{$req}|array|min:1|max:500",
            'items.*.product_id' => 'required|integer',
            'items.*.product_variant_id' => 'nullable|integer',
            'items.*.quantity' => 'required|integer|min:1|max:100000',
            'items.*.unit_label' => 'nullable|string|max:40',
        ]);
    }

    /** No cross-store products: every line must come from this store's listing. */
    private function assertStoreProducts(Business $business, array $items, ?SavedOrder $existing = null): void
    {
        $ids = collect($items)->pluck('product_id')->unique();
        $listed = Product::withTrashed()->where('business_id', $business->id)->whereIn('id', $ids)->pluck('id');
        $missing = $ids->diff($listed);

        // Lines already in the template may stay even if the product is now hidden.
        if ($existing && $missing->isNotEmpty()) {
            $missing = $missing->diff($existing->items()->pluck('product_id'));
        }

        // New lines must be currently visible in this store.
        $kept = $existing ? $existing->items()->pluck('product_id') : collect();
        $newIds = $ids->diff($kept);
        $visibleNew = Product::where('business_id', $business->id)->whereIn('id', $newIds)
            ->where('is_published', true)->where('is_draft', false)->pluck('id');

        if ($missing->isNotEmpty() || $newIds->diff($visibleNew)->isNotEmpty()) {
            abort(response()->json(['message' => 'Not listed in this store.', 'product_ids' => $missing->merge($newIds->diff($visibleNew))->values()], 422));
        }
    }

    private function writeItems(SavedOrder $saved, array $items): void
    {
        foreach (array_values($items) as $i => $item) {
            $saved->items()->create([
                'product_id' => $item['product_id'],
                'product_variant_id' => $item['product_variant_id'] ?? null,
                'quantity' => $item['quantity'],
                'unit_label' => $item['unit_label'] ?? null,
                'position' => $i,
            ]);
        }
    }

    private function authorizeOwner(Request $request, SavedOrder $savedOrder): void
    {
        if ((int) $savedOrder->user_id !== (int) $request->user()->id) {
            abort(404);
        }
    }

    /** Split the template into orderable lines and hidden lines (never deleted). */
    private function present(SavedOrder $saved): array
    {
        $saved->load('items.product');
        $active = [];
        $hidden = [];

        foreach ($saved->items as $item) {
            $p = $item->product;
            $visible = $p && ! $p->trashed() && $p->is_published && ! $p->is_draft && (int) $p->business_id === (int) $saved->business_id;
            $row = [
                'id' => $item->id,
                'product_id' => $item->product_id,
                'product_variant_id' => $item->product_variant_id,
                'quantity' => $item->quantity,
                'unit_label' => $item->unit_label,
                'name' => $p?->name,
                'unit' => $p?->unit,
                'unit_price' => $visible ? (float) $p->selling_price : null,
            ];
            if ($visible) {
                $active[] = $row;
            } else {
                $hidden[] = $row + ['reason' => 'Not currently available in this store'];
            }
        }

        return [
            'id' => $saved->id,
            'name' => $saved->name,
            'business_id' => $saved->business_id,
            'updated_at' => $saved->updated_at,
            'items' => $active,
            'hidden_items' => $hidden,
        ];
    }
}
