<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Review;
use App\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ReviewController extends Controller
{
    public function index(Request $request, Product $product)
    {
        $reviews = $product->reviews()
            ->with('user:id,name')
            ->where('is_approved', true)
            ->orderBy('created_at', 'desc')
            ->paginate(20);

        $approved = $product->reviews()->where('is_approved', true);
        $avgRating = (clone $approved)->avg('rating');
        $totalReviews = (clone $approved)->count();

        // How often each picked feedback appears, most common first.
        $tagCounts = [];
        foreach ((clone $approved)->whereNotNull('tags')->pluck('tags') as $tags) {
            foreach ((array) $tags as $tag) {
                $tagCounts[$tag] = ($tagCounts[$tag] ?? 0) + 1;
            }
        }
        arsort($tagCounts);

        $breakdown = [];
        $byStar = (clone $approved)->selectRaw('rating, count(*) as total')->groupBy('rating')->pluck('total', 'rating');
        foreach ([5, 4, 3, 2, 1] as $star) {
            $breakdown[$star] = (int) ($byStar[$star] ?? 0);
        }

        $mine = $request->user()
            ? $product->reviews()->where('user_id', $request->user()->id)->latest()->first()
            : null;

        return response()->json([
            'reviews' => $reviews,
            'average_rating' => round($avgRating ?? 0, 1),
            'total_reviews' => $totalReviews,
            'tag_counts' => $tagCounts,
            'breakdown' => $breakdown,
            'my_review' => $mine,
        ]);
    }

    public function store(Request $request, Product $product)
    {
        $validated = $request->validate([
            'rating' => 'required|integer|min:1|max:5',
            'comment' => 'nullable|string|max:1000',
            'order_id' => 'nullable|exists:orders,id',
            'tags' => 'nullable|array|max:6',
            'tags.*' => ['string', Rule::in(Review::FEEDBACK_TAGS)],
        ]);

        $tags = array_values(array_unique($validated['tags'] ?? []));

        // One rating per customer per product: rating again changes it.
        $existing = Review::where('product_id', $product->id)
            ->where('user_id', $request->user()->id)
            ->first();

        if ($existing) {
            $existing->update([
                'rating' => $validated['rating'],
                'tags' => $tags ?: null,
                'comment' => array_key_exists('comment', $validated) ? $validated['comment'] : $existing->comment,
            ]);

            return response()->json([
                'message' => 'Maoni yamesasishwa.',
                'review' => $existing->fresh()->load('user:id,name'),
            ]);
        }

        $review = Review::create([
            'product_id' => $product->id,
            'user_id' => $request->user()->id,
            'order_id' => $validated['order_id'] ?? null,
            'rating' => $validated['rating'],
            'comment' => $validated['comment'] ?? null,
            'tags' => $tags ?: null,
            'is_approved' => true,
        ]);

        return response()->json([
            'message' => 'Maoni yameandikwa.',
            'review' => $review->load('user:id,name'),
        ], 201);
    }

    public function update(Request $request, Review $review)
    {
        if ($review->user_id !== $request->user()->id) {
            abort(403, __('You do not have permission to update this review.'));
        }

        $validated = $request->validate([
            'rating' => 'sometimes|integer|min:1|max:5',
            'comment' => 'nullable|string|max:1000',
            'tags' => 'nullable|array|max:6',
            'tags.*' => ['string', Rule::in(Review::FEEDBACK_TAGS)],
        ]);

        $review->update($validated);

        return response()->json([
            'message' => 'Maoni yamesasishwa.',
            'review' => $review->fresh()->load('user:id,name'),
        ]);
    }

    public function destroy(Request $request, Review $review)
    {
        if ($review->user_id !== $request->user()->id) {
            abort(403, __('You do not have permission to delete this review.'));
        }

        $review->delete();

        return response()->json(['message' => 'Maoni yamefutwa.']);
    }
}
