<?php

namespace App\Support;

use App\Models\Business;
use App\Models\OrderItem;
use App\Models\ProductImage;
use Illuminate\Support\Collection;

/**
 * Picture for a delivery card: the first product photo of the linked order,
 * otherwise the shop logo. Loaded in two queries for a whole list.
 */
class DeliveryCovers
{
    public static function attach(iterable $deliveries): void
    {
        $list = collect($deliveries);
        if ($list->isEmpty()) {
            return;
        }

        $orderIds = $list->pluck('order_id')->filter()->unique();
        $productByOrder = OrderItem::whereIn('order_id', $orderIds)->orderBy('id')->get(['order_id', 'product_id'])
            ->groupBy('order_id')->map(fn (Collection $items) => $items->first()->product_id);

        $imageByProduct = ProductImage::whereIn('product_id', $productByOrder->values()->unique())
            ->orderByDesc('is_primary')->orderBy('sort_order')->orderBy('id')->get(['product_id', 'image_path'])
            ->groupBy('product_id')->map(fn (Collection $rows) => $rows->first()->image_path);

        $logoByBusiness = Business::whereIn('id', $list->pluck('business_id')->filter()->unique())
            ->get(['id', 'business_logo'])->pluck('business_logo', 'id');

        foreach ($list as $delivery) {
            $productId = $productByOrder->get($delivery->order_id);
            $path = ($productId ? $imageByProduct->get($productId) : null) ?: $logoByBusiness->get($delivery->business_id);
            $delivery->setAttribute('cover_image', self::url($path));
        }
    }

    private static function url(?string $path): ?string
    {
        if (! $path) {
            return null;
        }

        return preg_match('#^https?://#i', $path) ? $path : url('storage/'.ltrim($path, '/'));
    }
}
