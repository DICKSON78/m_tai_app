<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PublicProductResource extends JsonResource
{
    /**
     * Transform a product for unauthenticated marketplace browsing.
     *
     * Buying price, raw stock quantity, reorder thresholds and other internal
     * inventory fields are intentionally omitted.
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'slug' => $this->slug,
            'description' => $this->description,
            'unit' => $this->unit,
            'image' => $this->image,
            'image_url' => $this->image ? $this->assetUrl($this->image) : null,
            'images' => $this->whenLoaded('images', function () {
                return $this->images->map(function ($image) {
                    return [
                        'id' => $image->id,
                        'url' => $image->image_path ? $this->assetUrl($image->image_path) : null,
                    ];
                });
            }),
            'selling_price' => (float) $this->selling_price,
            'price' => (float) $this->price,
            'compare_at_price' => $this->compare_at_price === null ? null : (float) $this->compare_at_price,
            'in_stock' => (int) $this->quantity > 0,
            // Create Order §2/§4: 1 unit → 2 columns, several → unit dropdown.
            'units' => $this->resource->sellingUnits(),
            'stock_status' => $this->stock_level,
            // Average stars (1-5) and how many customers rated, when the query loaded them.
            'rating' => $this->when(
                array_key_exists('rating_count', $this->resource->getAttributes()),
                fn () => round((float) ($this->resource->rating_avg ?? 0), 1)
            ),
            'rating_count' => $this->when(
                array_key_exists('rating_count', $this->resource->getAttributes()),
                fn () => (int) $this->resource->rating_count
            ),
            'category' => $this->whenLoaded('category', function () {
                return [
                    'id' => $this->category->id,
                    'name' => $this->category->name,
                ];
            }),
            'business' => $this->whenLoaded('business', function () {
                return [
                    'id' => $this->business->id,
                    'business_name' => $this->business->business_name,
                    'business_code' => $this->business->business_code,
                    'code' => $this->business->business_code,
                    'logo_url' => $this->business->logo_url,
                ];
            }),
        ];
    }

    private function assetUrl(?string $path): ?string
    {
        if (! $path) {
            return null;
        }

        if (preg_match('#^https?://#i', $path)) {
            return $path;
        }

        return url('storage/'.ltrim($path, '/'));
    }
}
