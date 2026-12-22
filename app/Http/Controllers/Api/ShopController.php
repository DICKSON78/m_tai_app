<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\PublicBusinessResource;
use App\Http\Resources\PublicProductResource;
use App\Models\Business;
use App\Models\Product;
use App\Services\SubscriptionLifecycle;
use Illuminate\Http\Request;

class ShopController extends Controller
{
    public function searchShops(Request $request)
    {
        $request->validate(['q' => 'nullable|string|min:1']);

        $businesses = Business::where('status', 'active')
            ->where('is_published', true)
            ->whereNotIn('id', $this->lifecycle()->dormantBusinessIds())
            ->when($request->filled('q'), function ($q) use ($request) {
                $q->where(function ($sub) use ($request) {
                    $sub->where('business_name', 'like', "%{$request->q}%")
                        ->orWhere('business_code', 'like', "%{$request->q}%")
                        ->orWhere('legacy_business_code', 'like', "%{$request->q}%");
                });
            })
            ->withCount('products')
            ->paginate(12);

        return PublicBusinessResource::collection($businesses);
    }

    /** Resolve a Shop Code (as printed on the shop's QR poster) to the shop. */
    public function byCode(string $code)
    {
        $business = Business::findByCode($code);
        if (! $business || ! $this->isPubliclyAvailable($business)) {
            return response()->json(['message' => __('No open shop has this Shop Code.')], 404);
        }
        $business->loadCount('products');

        return new PublicBusinessResource($business);
    }

    public function openShop(Request $request, Business $business)
    {
        if (! $this->isPubliclyAvailable($business)) {
            return response()->json(['message' => __('This shop is not open.')], 404);
        }

        $business->loadCount('products');
        $business->load(['products' => function ($q) {
            $q->where('is_published', true)
              ->where('is_draft', false)
              ->where('quantity', '>', 0)
              ->where('is_discontinued', false)
              ->with('category');
        }]);

        return (new PublicBusinessResource($business))->additional([
            'closure_notice' => $this->lifecycle()->closureNotice($business),
        ]);
    }

    /** Req §14: warn at checkout when the shop is in its closure-warning window. */
    public function closureNotice(Business $business)
    {
        return response()->json([
            'business_id' => $business->id,
            'closure_notice' => $this->lifecycle()->closureNotice($business),
        ]);
    }

    public function shopProducts(Request $request, Business $business)
    {
        if (! $this->isPubliclyAvailable($business)) {
            return response()->json(['message' => __('This shop is not open.')], 404);
        }

        $products = $business->products()
            ->where('is_published', true)
            ->where('is_draft', false)
            ->where('is_discontinued', false)
            ->when(! $request->boolean('include_out_of_stock'), function ($q) {
                $q->where('quantity', '>', 0);
            }, function ($q) {
                // Create Order §8: 1–29 days at zero stay orderable; 30+ hide.
                $q->visibleToCustomers();
            })
            ->with(['category', 'images', 'units'])
            ->withAvg(['reviews as rating_avg' => fn ($q) => $q->where('is_approved', true)], 'rating')
            ->withCount(['reviews as rating_count' => fn ($q) => $q->where('is_approved', true)]);

        if ($request->filled('search')) {
            $products->where(function ($q) use ($request) {
                $q->where('name', 'like', "%{$request->search}%")
                  ->orWhere('description', 'like', "%{$request->search}%");
            });
        }

        if ($request->filled('category_id')) {
            $products->where('category_id', $request->category_id);
        } elseif ($request->filled('category')) {
            $cat = $request->category;
            $products->whereHas('category', function ($q) use ($cat) {
                $q->where('id', $cat)->orWhere('slug', $cat);
            });
        }

        $categories = $business->categories()
            ->select('id', 'name', 'slug')
            ->orderBy('name')
            ->get();

        $perPage = min(50, max(1, (int) $request->integer('per_page', 20)));
        $products = $products->orderBy('name')->paginate($perPage);

        return PublicProductResource::collection($products)->additional([
            'categories' => $categories,
            'closure_notice' => $this->lifecycle()->closureNotice($business),
        ]);
    }

    /**
     * Authenticated shop product listing used by existing dashboard consumers.
     * This intentionally keeps the legacy response shape and fields.
     */
    public function products(Request $request)
    {
        $query = Product::where('is_published', true)
            ->where('quantity', '>', 0)
            ->where('is_discontinued', false)
            ->whereHas('business', function ($q) {
                $q->where('status', 'active')
                  ->where('is_published', true);
            })
            ->whereNotIn('business_id', $this->lifecycle()->dormantBusinessIds())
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
            ->where('is_discontinued', false)
            ->whereHas('business', function ($q) {
                $q->where('status', 'active')
                  ->where('is_published', true);
            })
            ->whereNotIn('business_id', $this->lifecycle()->dormantBusinessIds())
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
            return response()->json(['message' => __('This product is not available.')], 404);
        }

        $product->load(['category', 'business', 'images'])
            ->loadAvg(['reviews as rating_avg' => fn ($q) => $q->where('is_approved', true)], 'rating')
            ->loadCount(['reviews as rating_count' => fn ($q) => $q->where('is_approved', true)]);

        if (! $product->business || ! $this->isPubliclyAvailable($product->business)) {
            return response()->json(['message' => __('This product is not available.')], 404);
        }

        return new PublicProductResource($product);
    }

    private function isPubliclyAvailable(Business $business): bool
    {
        return $business->status === 'active'
            && (bool) $business->is_published
            && ! $this->lifecycle()->isDormant($business);
    }

    private function lifecycle(): SubscriptionLifecycle
    {
        return app(SubscriptionLifecycle::class);
    }
}
