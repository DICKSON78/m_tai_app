<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Create Order §2: the Business Owner registers the selling units a product
 * is sold in, each with its own price (Piece 500, Carton 10,000). M-TAI never
 * invents units or multiplies prices; pack size is optional and only used for
 * stock accounting when the owner sets it.
 */
class ProductUnitController extends Controller
{
    private function authorizeOwner(Request $request, Product $product): void
    {
        abort_unless($product->business && (int) $product->business->user_id === (int) $request->user()->id, 403, __('You do not have permission'));
    }

    public function index(Request $request, Product $product)
    {
        $this->authorizeOwner($request, $product);

        return response()->json(['data' => $product->units()->get()]);
    }

    /** Replace the product's unit list (empty list = sold in its own unit at its selling price). */
    public function sync(Request $request, Product $product)
    {
        $this->authorizeOwner($request, $product);
        $validated = $request->validate([
            'units' => 'present|array|max:10',
            'units.*.unit_label' => 'required|string|max:40|distinct:ignore_case',
            'units.*.price' => 'required|numeric|min:0',
            'units.*.pack_size' => 'nullable|integer|min:1|max:100000',
            'units.*.is_default' => 'sometimes|boolean',
        ]);

        $rows = collect($validated['units'])->values();
        $defaultIndex = $rows->search(fn ($u) => ! empty($u['is_default']));
        $defaultIndex = $defaultIndex === false ? 0 : $defaultIndex;
        $old = $product->units()->get(['unit_label', 'price', 'pack_size', 'is_default'])->toArray();

        DB::transaction(function () use ($product, $rows, $defaultIndex) {
            $product->units()->delete();
            foreach ($rows as $i => $u) {
                $product->units()->create([
                    'unit_label' => trim($u['unit_label']),
                    'price' => $u['price'],
                    'pack_size' => $u['pack_size'] ?? null,
                    'is_default' => $i === $defaultIndex,
                    'position' => $i,
                ]);
            }
            // Keep the listing price/unit in step with the default unit.
            if ($rows->isNotEmpty()) {
                $d = $rows[$defaultIndex];
                $product->forceFill(['selling_price' => $d['price'], 'unit' => trim($d['unit_label'])])->save();
            }
        });

        AuditLog::log('product_units_updated', $product, ['units' => $old], ['units' => $rows->all()]);

        return response()->json(['message' => __('Selling units saved.'), 'data' => $product->units()->get()]);
    }
}
