<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Business;
use App\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Support\Facades\Storage;

class ProductController extends Controller
{
    public function index(Request $request, Business $business)
    {
        $request->validate([
            'category' => 'nullable|integer|exists:categories,id',
            'search' => 'nullable|string|max:255',
            'status' => 'nullable|in:published,draft,all',
            'low_stock' => 'nullable|boolean',
            'stock' => 'nullable|in:all,in_stock,low,out',
            'per_page' => 'nullable|integer|min:1|max:200',
        ]);

        if ($business->user_id !== $request->user()->id) {
            abort(403, __('You do not have permission'));
        }

        $products = $business->products()
            ->with('category:id,name')
            ->when($request->category, fn($q, $v) => $q->where('category_id', $v))
            ->when($request->search, function ($q, $v) {
                $q->where(function ($q) use ($v) {
                    $q->where('name', 'like', "%{$v}%")
                        ->orWhere('description', 'like', "%{$v}%")
                        ->orWhere('sku', 'like', "%{$v}%")
                        ->orWhere('barcode', $v);
                });
            })
            ->when($request->status === 'published', fn($q) => $q->where('is_published', true))
            ->when($request->status === 'draft', fn($q) => $q->where('is_draft', true))
            ->when($request->low_stock, fn($q) => $q->where('quantity', '<=', 5))
            ->when($request->stock === 'low', fn($q) => $q->where('quantity', '>', 0)->where('quantity', '<=', 5))
            ->when($request->stock === 'out', fn($q) => $q->where('quantity', '<=', 0))
            ->when($request->stock === 'in_stock', fn($q) => $q->where('quantity', '>', 5))
            ->orderBy('created_at', 'desc')
            ->paginate($request->per_page ?? 15);

        return response()->json($products);
    }

    public function productStats(Request $request, Business $business)
    {
        if ($business->user_id !== $request->user()->id) {
            abort(403, __('You do not have permission'));
        }

        $base = $business->products();

        return response()->json([
            'total' => (clone $base)->count(),
            'published' => (clone $base)->where('is_published', true)->count(),
            'draft' => (clone $base)->where('is_draft', true)->count(),
            'in_stock' => (clone $base)->where('quantity', '>', 5)->count(),
            'low_stock' => (clone $base)->where('quantity', '>', 0)->where('quantity', '<=', 5)->count(),
            'out_of_stock' => (clone $base)->where('quantity', '<=', 0)->count(),
            'stock_value' => (float) (clone $base)->selectRaw('COALESCE(SUM(quantity * buying_price), 0) as v')->value('v'),
            'total_units' => (int) (clone $base)->sum('quantity'),
        ]);
    }

    public function store(Request $request, Business $business)
    {
        $validated = $request->validate([
            'business_id' => 'nullable|integer|exists:businesses,id',
            'category_id' => 'nullable|integer|exists:categories,id',
            'name' => 'required|string|max:255',
            'description' => 'nullable|string|max:2000',
            'image' => 'nullable|image|mimes:jpeg,png,jpg,gif,webp|max:2048',
            'buying_price' => 'nullable|numeric|min:0',
            'selling_price' => 'required|numeric|min:0',
            'wholesale_price' => 'nullable|numeric|min:0',
            'retail_price' => 'nullable|numeric|min:0',
            'quantity' => 'required|integer|min:0',
            'unit' => 'nullable|string|max:50',
            'sku' => 'nullable|string|max:255',
            'barcode' => 'nullable|string|max:255',
            'low_stock_threshold' => 'nullable|integer|min:0',
            'reorder_quantity' => 'nullable|integer|min:0',
            'is_track_stock' => 'nullable|boolean',
            'location' => 'nullable|string|max:255',
            'status' => 'sometimes|in:published,draft',
        ]);

        $business = $request->input('business_id') ? Business::findOrFail($request->input('business_id')) : $business;

        if ($business->user_id !== $request->user()->id) {
            abort(403, __('You do not have permission'));
        }

        $this->ensureBarcodeFree($business->id, $validated['barcode'] ?? null);

        $validated['business_id'] = $business->id;
        $validated['user_id'] = $request->user()->id;
        $validated['is_published'] = ($validated['status'] ?? 'draft') === 'published';
        $validated['is_draft'] = ! $validated['is_published'];
        unset($validated['status']);
        $validated['slug'] = Str::slug($validated['name']) . '-' . Str::random(5);
        $validated = $this->withoutNullDefaults($validated);
        $validated['buying_price'] = $validated['buying_price'] ?? 0;

        if ($request->hasFile('image')) {
            $validated['image'] = $request->file('image')->store('products', 'public');
        }

        $product = Product::create($validated);

        return response()->json($product, 201);
    }

    public function show(Request $request, Product $product)
    {
        $business = $product->business;

        if ($business->user_id !== $request->user()->id) {
            abort(403, __('You do not have permission'));
        }

        $product->load('category');
        $product->loadCount(['orderItems', 'stockMovements']);

        return response()->json($product);
    }

    /** One barcode per shop, so a scan always finds exactly one product (bulk import enforces the same). */
    private function ensureBarcodeFree(int $businessId, ?string $barcode, ?int $exceptId = null): void
    {
        if (! filled($barcode)) {
            return;
        }

        $taken = Product::where('business_id', $businessId)
            ->where('barcode', $barcode)
            ->when($exceptId, fn ($q) => $q->where('id', '!=', $exceptId))
            ->exists();

        if ($taken) {
            throw \Illuminate\Validation\ValidationException::withMessages([
                'barcode' => [__('Barcode :code is already used.', ['code' => $barcode])],
            ]);
        }
    }

    public function update(Request $request, Product $product)
    {
        $business = $product->business;

        if ($business->user_id !== $request->user()->id) {
            abort(403, __('You do not have permission'));
        }

        $validated = $request->validate([
            'category_id' => 'nullable|integer|exists:categories,id',
            'name' => 'sometimes|string|max:255',
            'description' => 'nullable|string|max:2000',
            'image' => 'nullable|image|mimes:jpeg,png,jpg,gif,webp|max:2048',
            'buying_price' => 'nullable|numeric|min:0',
            'selling_price' => 'sometimes|numeric|min:0',
            'wholesale_price' => 'nullable|numeric|min:0',
            'retail_price' => 'nullable|numeric|min:0',
            'quantity' => 'sometimes|integer|min:0',
            'unit' => 'nullable|string|max:50',
            'sku' => 'nullable|string|max:255',
            'barcode' => 'nullable|string|max:255',
            'low_stock_threshold' => 'nullable|integer|min:0',
            'reorder_quantity' => 'nullable|integer|min:0',
            'is_track_stock' => 'nullable|boolean',
            'location' => 'nullable|string|max:255',
            'status' => 'sometimes|in:published,draft',
            // Create Order §8: merchant-managed, separate from zero stock.
            'is_discontinued' => 'sometimes|boolean',
        ]);

        $this->ensureBarcodeFree($business->id, $validated['barcode'] ?? null, $product->id);

        if ($request->hasFile('image')) {
            if ($product->image) {
                Storage::disk('public')->delete($product->image);
            }
            $validated['image'] = $request->file('image')->store('products', 'public');
        }

        $validated = $this->withoutNullDefaults($validated);
        if (array_key_exists('buying_price', $validated) && $validated['buying_price'] === null) {
            unset($validated['buying_price']);
        }

        if (array_key_exists('status', $validated)) {
            $validated['is_published'] = $validated['status'] === 'published';
            $validated['is_draft'] = ! $validated['is_published'];
            unset($validated['status']);
        }

        $product->update($validated);

        return response()->json($product);
    }

    /** Drop nulls for NOT NULL columns so the column defaults apply instead of failing the insert. */
    private function withoutNullDefaults(array $validated): array
    {
        foreach (['low_stock_threshold', 'reorder_quantity', 'is_track_stock'] as $key) {
            if (array_key_exists($key, $validated) && $validated[$key] === null) {
                unset($validated[$key]);
            }
        }

        return $validated;
    }

    public function destroy(Request $request, Product $product)
    {
        $business = $product->business;

        if ($business->user_id !== $request->user()->id) {
            abort(403, __('You do not have permission'));
        }

        if ($product->orderItems()->count() > 0) {
            return response()->json(['message' => __('A product linked to orders cannot be deleted.')], 422);
        }

        $product->delete();

        return response()->json(['message' => __('Item deleted.')]);
    }

    public function publish(Request $request, Product $product)
    {
        $business = $product->business;

        if ($business->user_id !== $request->user()->id) {
            abort(403, __('You do not have permission'));
        }

        $product->update([
            'is_published' => true,
            'is_draft' => false,
        ]);

        return response()->json([
            'message' => __('Product published.'),
            'product' => $product,
        ]);
    }

    public function togglePublish(Request $request, Product $product)
    {
        $business = $product->business;

        if ($business->user_id !== $request->user()->id) {
            abort(403, __('You do not have permission'));
        }

        $wasPublished = (bool) $product->is_published;

        $product->update([
            'is_published' => !$wasPublished,
            'is_draft' => $wasPublished,
        ]);

        return response()->json([
            'message' => $product->is_published ? __('Product published.') : __('Product saved as draft.'),
            'product' => $product->fresh(),
        ]);
    }

    public function stock(Request $request, Product $product)
    {
        $business = $product->business;

        if ($business->user_id !== $request->user()->id) {
            abort(403, __('You do not have permission'));
        }

        $data = $request->validate([
            'quantity' => 'required|integer|min:0',
            'action' => 'required|in:add,subtract',
        ]);

        if ($data['action'] === 'add') {
            $product->increment('quantity', $data['quantity']);
        } else {
            if ($product->quantity < $data['quantity']) {
                return response()->json(['message' => __('Not enough stock.')], 400);
            }
            $product->decrement('quantity', $data['quantity']);
        }

        $product->refresh();

        return response()->json([
            'message' => __('Stock updated.'),
            'quantity' => $product->quantity,
        ]);
    }
}
