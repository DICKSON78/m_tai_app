<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\PublicBusinessResource;
use App\Http\Resources\PublicProductResource;
use App\Models\Business;
use App\Models\Product;
use Illuminate\Http\Request;

class ShopController extends Controller
{
    public function searchShops(Request $request)
    {
        $request->validate(['q' => 'nullable|string|min:1']);

        $businesses = Business::where('status', 'active')
            ->where('is_published', true)
            ->when($request->filled('q'), function ($q) use ($request) {
                $q->where(function ($sub) use ($request) {
                    $sub->where('business_name', 'like', "%{$request->q}%")
                        ->orWhere('business_code', 'like', "%{$request->q}%");
                });
            })
            ->withCount('products')
            ->paginate(12);

        return PublicBusinessResource::collection($businesses);
    }

    public function openShop(Request $request, Business $business)
    {
        if (! $this->isPubliclyAvailable($business)) {
            return response()->json(['message' => 'Duka hili halijafunguliwa.'], 404);
        }

        $business->loadCount('products');
        $business->load(['products' => function ($q) {
            $q->where('is_published', true)
              ->where('is_draft', false)
              ->where('quantity', '>', 0)
              ->with('category');
        }]);

        return new PublicBusinessResource($business);
    }

    public function shopProducts(Request $request, Business $business)
    {
        if (! $this->isPubliclyAvailable($business)) {
            return response()->json(['message' => 'Duka hili halijafunguliwa.'], 404);
        }

        $products = $business->products()
            ->where('is_published', true)
            ->where('is_draft', false)
            ->where('quantity', '>', 0)
            ->with('category');

        if ($request->has('search')) {
            $products->where(function ($q) use ($request) {
                $q->where('name', 'like', "%{$request->search}%")
                  ->orWhere('description', 'like', "%{$request->search}%");
            });
        }

        if ($request->has('category_id')) {
            $products->where('category_id', $request->category_id);
        }

        $products = $products->orderBy('name')->paginate(20);

        return PublicProductResource::collection($products);
    }

    /**
     * Authenticated shop product listing used by existing dashboard consumers.
     * This intentionally keeps the legacy response shape and fields.
     */
    public function products(Request $request)
    {
        $query = Product::where('is_published', true)
            ->where('quantity', '>', 0)
            ->whereHas('business', function ($q) {
                $q->where('status', 'active')
                  ->where('is_published', true);
            })
            ->with(['category', 'business:id,business_name', 'images']);

        if ($request->has('search')) {
            $query->where(function ($q) use ($request) {
                $q->where('name', 'like', "%{$request->search}%")
                  ->orWhere('description', 'like', "%{$request->search}%");
            });
        }

        if ($request->has('category_id')) {
            $query->where('category_id', $request->category_id);
        }

        $products = $query->orderBy('name')->paginate(20);

        $products->getCollection()->transform(function ($product) {
            $product->setAttribute('images', $product->images->map(function ($img) {
                return [
                    'id' => $img->id,
                    'url' => $img->image_path
                        ? (preg_match('#^https?://#i', $img->image_path)
                            ? $img->image_path
                            : url('storage/'.ltrim($img->image_path, '/')))
                        : null,
                ];
            }));
            $product->setAttribute('stock_status', $product->stock_level);

            return $product;
        });

        return response()->json($products);
    }

    public function publicProducts(Request $request)
    {
        $query = Product::where('is_published', true)
            ->where('is_draft', false)
            ->where('quantity', '>', 0)
            ->whereHas('business', function ($q) {
                $q->where('status', 'active')
                  ->where('is_published', true);
            })
            ->with(['category', 'business', 'images']);

        if ($request->has('search')) {
            $query->where(function ($q) use ($request) {
                $q->where('name', 'like', "%{$request->search}%")
                  ->orWhere('description', 'like', "%{$request->search}%");
            });
        }

        if ($request->has('category_id')) {
            $query->where('category_id', $request->category_id);
        }

        $products = $query->orderBy('name')->paginate(20);

        return PublicProductResource::collection($products);
    }

    public function productDetail(Request $request, Product $product)
    {
        if (! $product->is_published || $product->is_draft) {
            return response()->json(['message' => 'Bidhaa hii haipatikani.'], 404);
        }

        $product->load(['category', 'business', 'images']);

        if (! $product->business || ! $this->isPubliclyAvailable($product->business)) {
            return response()->json(['message' => 'Bidhaa hii haipatikani.'], 404);
        }

        return new PublicProductResource($product);
    }

    private function isPubliclyAvailable(Business $business): bool
    {
        return $business->status === 'active' && (bool) $business->is_published;
    }
}
