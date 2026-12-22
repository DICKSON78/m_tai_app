<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Business;
use App\Models\CheckoutRequest;
use App\Models\Coupon;
use App\Models\CouponUsage;
use App\Models\Customer;
use App\Models\Currency;
use App\Models\Order;
use App\Models\Product;
use App\Models\TaxRate;
use App\Models\UserNotification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class OrderController extends Controller
{
    /**
     * Personal customer mode for any signed-in user.
     *
     * The personal flag is set from the route, not from client input, so the
     * generic checkout used by employee POS flows keeps its existing behavior.
     */
    public function personalCheckout(Request $request)
    {
        $request->attributes->set('personal_mode', true);

        return $this->checkout($request);
    }

    public function personalStoreCheckout(Request $request, Business $business)
    {
        $request->attributes->set('personal_mode', true);

        return $this->storeCheckout($request, $business);
    }

    public function checkout(Request $request)
    {
        $validated = $request->validate([
            'customer_name' => 'required|string|max:255',
            'customer_phone' => 'required|string|max:20',
            'delivery_address' => 'nullable|string|max:500',
            // Uber-style: deliver to a pinned point with a chosen vehicle (fare from distance).
            'delivery_requested' => 'sometimes|boolean',
            'delivery_vehicle_type' => 'nullable|required_if:delivery_requested,true,1|string|exists:delivery_rates,vehicle_type',
            // How big the load is; the chosen vehicle must be able to carry it.
            'delivery_load_size' => 'nullable|in:'.implode(',', \App\Services\DeliveryFareService::loadSizeKeys()),
            'delivery_latitude' => 'nullable|required_if:delivery_requested,true,1|numeric|between:-90,90',
            'delivery_longitude' => 'nullable|required_if:delivery_requested,true,1|numeric|between:-180,180',
            'payment_method' => 'required|in:cash,mobile_money,bank_transfer,card,other',
            'notes' => 'nullable|string|max:1000',
            'customer_type' => 'sometimes|in:registered,guest,walk_in',
            'price_type' => 'sometimes|in:selling,wholesale,retail',
            'coupon_code' => 'nullable|string|max:50',
            'currency_code' => 'nullable|string|size:3',
            'exchange_rate' => 'nullable|numeric|min:0',
            'idempotency_key' => 'nullable|string|max:255',
        ]);

        // The chosen vehicle must be big enough for the load.
        if (! empty($validated['delivery_requested'])
            && ! \App\Services\DeliveryFareService::fits($validated['delivery_vehicle_type'] ?? null, $validated['delivery_load_size'] ?? null)) {
            throw \Illuminate\Validation\ValidationException::withMessages([
                'delivery_vehicle_type' => [app(\App\Services\DeliveryFareService::class)->tooSmallMessage($validated['delivery_vehicle_type'], $validated['delivery_load_size'])],
            ]);
        }

        $currencyCode = strtoupper($validated['currency_code'] ?? 'TZS');
        $exchangeRate = (float) ($validated['exchange_rate'] ?? 1);
        $currencyId = null;

        if ($currencyCode !== 'TZS') {
            $currency = Currency::where('code', $currencyCode)->where('is_active', true)->first();
            if (! $currency) {
                return response()->json(['message' => "Currency '{$currencyCode}' is not supported."], 422);
            }
            $currencyId = $currency->id;

            if (! isset($validated['exchange_rate'])) {
                $baseCurrency = Currency::where('is_base', true)->first();
                $rate = $baseCurrency
                    ? \App\Models\ExchangeRate::where('business_id', auth()->user()?->businesses()->first()?->id ?? 0)
                        ->where('from_currency', $baseCurrency->code)
                        ->where('to_currency', $currencyCode)
                        ->where('is_active', true)
                        ->latest('effective_date')
                        ->first()
                    : null;
                $exchangeRate = $rate ? (float) $rate->rate : 1;
            }
        }

        $priceType = $validated['price_type'] ?? 'selling';

        $cart = $this->cartFromRequest($request);

        $hasStoredFingerprint = method_exists($request, 'hasSession')
            && $request->hasSession()
            && $request->session()->has('last_checkout_fingerprint');

        if (empty($cart) && ! $hasStoredFingerprint) {
            return response()->json(['message' => 'Cart is empty. Please add products.'], 422);
        }

        $grouped = [];

        if (! empty($cart)) {
            $products = Product::whereIn('id', collect($cart)->pluck('product_id'))->get()->keyBy('id');

            foreach ($cart as $key => $item) {
                $product = $products->get($item['product_id']);
                // A published listing is not a stock confirmation. The store
                // confirms availability (and any externally sourced quantity)
                // after submission, so zero recorded stock is not rejected here.
                if (! $product || ! $product->isOrderable()) {
                    return response()->json([
                        'message' => __('":name" is not available for ordering.', ['name' => $product?->name]),
                    ], 422);
                }

                // Create Order §2/§4: the chosen selling unit carries its own merchant price.
                $unit = null;
                if (! empty($item['product_unit_id'])) {
                    $unit = \App\Models\ProductUnit::where('id', $item['product_unit_id'])->where('product_id', $product->id)->first();
                    if (! $unit) {
                        return response()->json([
                            'message' => __('The selected unit is not registered for ":name".', ['name' => $product->name]),
                        ], 422);
                    }
                } elseif ($product->units()->exists()) {
                    $unit = $product->units()->first(); // default unit
                }
                $catalogPrice = $unit ? round((float) $unit->price, 2) : $this->catalogPrice($product, $priceType);

                if (array_key_exists('price', $item) && $item['price'] !== null && $item['price'] !== '') {
                    if (! is_numeric($item['price'])) {
                        return response()->json([
                            'message' => "The supplied price for '{$product->name}' is invalid.",
                        ], 422);
                    }

                    if (abs(round((float) $item['price'], 2) - $catalogPrice) > 0.009) {
                        return response()->json([
                            'message' => "The price for '{$product->name}' has changed. Please review your cart and try again.",
                        ], 422);
                    }
                }

                $businessId = $product->business_id;
                $grouped[$businessId][] = [
                    'key' => $key,
                    'product' => $product,
                    'quantity' => $item['quantity'],
                    'price' => $catalogPrice,
                    'unit' => $unit,
                ];
            }

            $businesses = Business::whereIn('id', array_keys($grouped))->get()->keyBy('id');
            foreach (array_keys($grouped) as $businessId) {
                $business = $businesses->get($businessId);
                if (! $business || $business->status !== 'active' || ! $business->is_published) {
                    return response()->json(['message' => 'One or more shops are not accepting orders.'], 422);
                }
                // Requirements §9: a DORMANT shop receives no new orders.
                if (app(\App\Services\SubscriptionLifecycle::class)->isDormant($business)) {
                    return response()->json([
                        'message' => 'This shop is temporarily unavailable and is not accepting new orders.',
                        'shop_state' => 'dormant',
                    ], 422);
                }
            }
        }

        $idempotency = $this->acquireCheckoutRequest($request, $validated, $cart, $priceType);
        if ($idempotency instanceof JsonResponse) {
            return $idempotency;
        }

        if (empty($cart)) {
            $idempotency->delete();

            return response()->json(['message' => 'Cart is empty. Please add products.'], 422);
        }

        $orders = [];

        DB::beginTransaction();

        try {
            foreach ($grouped as $businessId => $items) {
                $business = Business::find($businessId);

                $subtotal = 0;
                $orderItemsData = [];

                foreach ($items as $item) {
                    $product = $item['product'];
                    $lineTotal = $item['price'] * $item['quantity'];
                    $subtotal += $lineTotal;

                    $orderItemsData[] = [
                        'product_id' => $product->id,
                        'product_unit_id' => $item['unit']?->id,
                        'unit_label' => $item['unit']?->unit_label ?? ($product->unit ?: null),
                        'pack_size' => $item['unit']?->pack_size,
                        'quantity' => $item['quantity'],
                        'unit_price' => $item['price'],
                        'total_price' => $lineTotal,
                        'availability_status' => 'pending',
                        'confirmed_quantity' => null,
                        'stock_deducted' => false,
                        'deducted_quantity' => 0,
                    ];
                }

                // Find or create customer per business. A normal customer or
                // an explicit personal-mode checkout is linked to the user;
                // generic/POS checkout keeps its existing guest behaviour.
                $user = $request->user();
                $linkToUser = $user && ($user->role === 'customer' || $this->isPersonalMode($request));

                $customerRecord = $linkToUser
                    ? Customer::where('business_id', $businessId)->where('user_id', $user->id)->first()
                    : null;

                if (! $customerRecord) {
                    $customerRecord = Customer::where('business_id', $businessId)
                        ->where('phone', $validated['customer_phone'])
                        ->first();
                }

                if ($customerRecord) {
                    if ($linkToUser && ! $customerRecord->user_id) {
                        $customerRecord->update(['user_id' => $user->id, 'is_guest' => false]);
                    }
                    $customer = $customerRecord;
                } else {
                    $customer = Customer::create([
                        'business_id' => $businessId,
                        'user_id' => $linkToUser ? $user->id : null,
                        'full_name' => $validated['customer_name'],
                        'phone' => $validated['customer_phone'],
                        'customer_code' => Customer::generateCustomerCode(),
                        'is_guest' => ! $linkToUser,
                        'customer_type' => $validated['customer_type'] ?? ($user ? 'registered' : 'walk_in'),
                    ]);
                }

                // Apply coupon discount
                $discount = 0;
                $couponUsageId = null;
                if (! empty($validated['coupon_code'])) {
                    $coupon = Coupon::where('business_id', $businessId)
                        ->where('code', $validated['coupon_code'])
                        ->where('is_active', true)
                        ->first();

                    if ($coupon && $coupon->isValid()) {
                        $discount = $coupon->calculateDiscount($subtotal);
                        $couponUsageId = $coupon->id;
                    }
                }

                // Apply tax from active TaxRate records for this business
                $activeTaxRates = TaxRate::where('business_id', $businessId)
                    ->where('is_active', true)
                    ->get();
                $combinedTaxRate = $activeTaxRates->sum('rate');

                // Fallback to business settings if no TaxRate records exist
                if ($combinedTaxRate === 0 && $business && is_array($business->settings)) {
                    $combinedTaxRate = (float) ($business->settings['tax_rate'] ?? 0);
                }

                $taxableAmount = max(0, $subtotal - $discount);
                $tax = round($taxableAmount * ($combinedTaxRate / 100), 2);
                $total = round($taxableAmount + $tax, 2);

                $order = Order::create([
                    'business_id' => $businessId,
                    'customer_id' => $customer->id,
                    'transaction_code' => Order::generateTransactionCode(),
                    'subtotal' => $subtotal,
                    'discount' => $discount,
                    'tax' => $tax,
                    'total' => $total,
                    'status' => 'pending',
                    'payment_status' => $total > 0 ? 'unpaid' : 'paid',
                    'stock_status' => 'pending',
                    'notes' => $validated['notes'] ?? null,
                    'delivery_address' => $validated['delivery_address'] ?? null,
                ] + $this->deliveryFieldsFor($validated, $business) + [
                    'currency_id' => $currencyId,
                    'currency_code' => $currencyCode,
                    'exchange_rate' => $exchangeRate,
                ]);

                foreach ($orderItemsData as $itemData) {
                    $order->items()->create($itemData);
                }

                $payment = $order->payments()->create([
                    'business_id' => $businessId,
                    'amount' => $total,
                    'method' => $validated['payment_method'],
                    'reference_number' => null,
                    'status' => 'pending',
                ]);

                // Record coupon usage
                if ($couponUsageId) {
                    CouponUsage::create([
                        'coupon_id' => $couponUsageId,
                        'user_id' => $request->user()?->id,
                        'order_id' => $order->id,
                        'discount_amount' => $discount,
                    ]);
                    Coupon::where('id', $couponUsageId)->increment('used_count');
                }

                $orders[] = $order->load(['items.product', 'payments', 'customer']);

                $this->notifyOwnerOfNewOrder($order, $business);
            }

            $responseBody = [
                'message' => 'Order placed successfully.',
                'orders' => collect($orders)->map(fn ($order) => $order->toArray())->all(),
                'total_orders' => count($orders),
            ];

            $idempotency->update([
                'status' => 'completed',
                'response_status' => 201,
                'response_body' => $responseBody,
            ]);

            DB::commit();

            if (method_exists($request, 'hasSession') && $request->hasSession()) {
                $request->session()->put('last_checkout_fingerprint', $this->checkoutFingerprint($request, $validated, $cart, $priceType));
                $request->session()->forget('cart');
            }

            return response()->json($responseBody, 201);
        } catch (\Exception $e) {
            DB::rollBack();
            $idempotency->delete();
            Log::error('Checkout failed: '.$e->getMessage(), ['trace' => $e->getTraceAsString()]);

            return response()->json(['message' => 'An error occurred while placing the order. Please try again.'], 500);
        }
    }

    /**
     * Store-scoped Create Order entry point. Products are matched only against
     * the store the customer entered; a mixed-store cart is rejected here.
     */
    public function storeCheckout(Request $request, Business $business)
    {
        $cart = $this->cartFromRequest($request);

        if (! empty($cart)) {
            $productIds = collect($cart)->pluck('product_id')->filter()->unique()->values()->all();

            $foreignProduct = Product::whereIn('id', $productIds)
                ->where('business_id', '!=', $business->id)
                ->exists();

            if ($foreignProduct) {
                return response()->json([
                    'message' => 'This order contains a product that is not listed in this store.',
                ], 422);
            }

            $request->merge(['items' => $cart]);
        }

        return $this->checkout($request);
    }

    private function isPersonalMode(Request $request): bool
    {
        return $request->attributes->get('personal_mode') === true;
    }

    private function cartFromRequest(Request $request): array
    {
        if ($request->has('items') && is_array($request->input('items'))) {
            return collect($request->input('items'))->map(function ($i) {
                return [
                    'product_id' => (int) ($i['product_id'] ?? 0),
                    'quantity' => (int) ($i['quantity'] ?? 1),
                    'price' => array_key_exists('price', $i) ? $i['price'] : null,
                    'product_unit_id' => isset($i['product_unit_id']) && $i['product_unit_id'] !== '' ? (int) $i['product_unit_id'] : null,
                ];
            })->filter(fn ($i) => $i['product_id'] > 0 && $i['quantity'] > 0)->values()->all();
        }

        if (method_exists($request, 'hasSession') && $request->hasSession()) {
            $sessionCart = $request->session()->get('cart', []);

            return is_array($sessionCart) ? $sessionCart : [];
        }

        return [];
    }

    /**
     * Owner/employee records store feedback after an order is submitted.
     * Inventory is adjusted for confirmed quantities only, and only up to the
     * stock actually held by the store (the remainder may be sourced outside
     * the recorded inventory).
     */
    public function confirmStock(Request $request, Order $order)
    {
        $validated = $request->validate([
            'items' => 'required|array|min:1',
            'items.*.order_item_id' => 'required|integer',
            'items.*.availability' => 'required|in:available,partially_available,out_of_stock',
            'items.*.confirmed_quantity' => 'nullable|integer|min:0',
        ]);

        $user = $request->user();
        $allowedIds = $user->businesses()->pluck('id')
            ->merge($user->employees()->pluck('business_id'))
            ->unique();

        if (! $allowedIds->contains($order->business_id)) {
            return response()->json(['message' => __('You do not have permission to confirm stock for this order.')], 403);
        }

        if (in_array($order->status, ['completed', 'cancelled'])) {
            return response()->json(['message' => __('Stock confirmation for this order is already closed.')], 422);
        }

        $orderItems = $order->items()->with('product')->get()->keyBy('id');
        $submitted = collect($validated['items'])->keyBy('order_item_id');

        if ($submitted->count() !== count($validated['items'])
            || $submitted->keys()->diff($orderItems->keys())->isNotEmpty()
            || $orderItems->keys()->diff($submitted->keys())->isNotEmpty()) {
            return response()->json(['message' => __('Confirm every item in this order.')], 422);
        }

        $confirmations = [];

        foreach ($orderItems as $item) {
            $entry = $submitted->get($item->id);
            $requestedQuantity = (int) $item->quantity;
            $availability = $entry['availability'];
            $hasQuantity = array_key_exists('confirmed_quantity', $entry) && $entry['confirmed_quantity'] !== null;
            $confirmedQuantity = $hasQuantity ? (int) $entry['confirmed_quantity'] : null;

            if ($availability === 'out_of_stock') {
                if ($confirmedQuantity !== null && $confirmedQuantity !== 0) {
                    return response()->json([
                        'message' => __('":name" is marked unavailable but has a confirmed quantity.', ['name' => $item->product?->name]),
                    ], 422);
                }
                $confirmedQuantity = 0;
            } elseif (! $hasQuantity) {
                $confirmedQuantity = $availability === 'available' ? $requestedQuantity : 0;
            }

            if ($availability === 'available' && $confirmedQuantity !== $requestedQuantity) {
                return response()->json([
                    'message' => __('":name" is already confirmed as available for the full requested quantity.', ['name' => $item->product?->name]),
                ], 422);
            }

            if ($availability === 'partially_available'
                && ($confirmedQuantity <= 0 || $confirmedQuantity >= $requestedQuantity)) {
                return response()->json([
                    'message' => __('The confirmed quantity for ":name" must be between 1 and :max.', ['name' => $item->product?->name, 'max' => $requestedQuantity - 1]),
                ], 422);
            }

            $confirmations[] = [
                'item' => $item,
                'availability' => $availability,
                'confirmed_quantity' => $confirmedQuantity,
            ];
        }

        DB::beginTransaction();

        try {
            foreach ($confirmations as $confirmation) {
                $item = $confirmation['item'];
                $availability = $confirmation['availability'];
                $confirmedQuantity = $confirmation['confirmed_quantity'];
                $product = $item->product;
                $previouslyDeducted = (int) $item->deducted_quantity;
                $heldStock = $product ? max(0, (int) $product->quantity) : 0;
                // Stock is kept in base units; convert only with the merchant's pack size (no hidden conversion, D-19).
                $packSize = max(1, (int) ($item->pack_size ?? 1));
                $desiredDeduction = min($confirmedQuantity * $packSize, $heldStock + $previouslyDeducted);
                $delta = $desiredDeduction - $previouslyDeducted;

                if ($product && $delta > 0) {
                    $product->decrement('quantity', $delta);
                    $product->stockMovements()->create([
                        'business_id' => $order->business_id,
                        'type' => 'sale',
                        'quantity' => $delta,
                        'balance_after' => (string) $product->fresh()->quantity,
                        'reference_type' => 'order',
                        'reference_id' => $order->id,
                        'notes' => 'Sale - stock confirmed for order',
                        'moved_by' => $user->id,
                    ]);
                } elseif ($product && $delta < 0) {
                    $product->increment('quantity', abs($delta));
                    $product->stockMovements()->create([
                        'business_id' => $order->business_id,
                        'type' => 'sale_return',
                        'quantity' => abs($delta),
                        'balance_after' => (string) $product->fresh()->quantity,
                        'reference_type' => 'order',
                        'reference_id' => $order->id,
                        'notes' => 'Stock confirmation revised - order',
                        'moved_by' => $user->id,
                    ]);
                }

                $item->update([
                    'availability_status' => $availability,
                    'confirmed_quantity' => $confirmedQuantity,
                    'stock_deducted' => $desiredDeduction > 0,
                    'deducted_quantity' => $desiredDeduction,
                    'confirmed_by' => $user->id,
                    'confirmed_at' => now(),
                ]);
            }

            $statuses = $order->items()->pluck('availability_status');
            $orderStockStatus = match (true) {
                $statuses->every(fn ($status) => $status === 'available') => 'available',
                $statuses->contains('available') || $statuses->contains('partially_available') => 'partially_available',
                default => 'out_of_stock',
            };

            $order->update(['stock_status' => $orderStockStatus]);

            DB::commit();

            $order->load(['items.product', 'payments', 'customer', 'business']);

            return response()->json([
                'message' => 'Upatikanaji wa agizo umethibitishwa.',
                'order' => $order,
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('Order stock confirmation failed: '.$e->getMessage(), ['trace' => $e->getTraceAsString()]);

            return response()->json(['message' => __('Error while confirming stock for the order.')], 500);
        }
    }

    private function restoreDeductedStock(Order $order, $user): void
    {
        foreach ($order->items()->with('product')->get() as $item) {
            $quantity = (int) $item->deducted_quantity;

            if (! $item->stock_deducted || $quantity <= 0 || ! $item->product) {
                continue;
            }

            $item->product->increment('quantity', $quantity);
            $item->product->stockMovements()->create([
                'business_id' => $order->business_id,
                'type' => 'sale_return',
                'quantity' => $quantity,
                'balance_after' => (string) $item->product->fresh()->quantity,
                'reference_type' => 'order',
                'reference_id' => $order->id,
                'notes' => 'Sale return - order cancelled',
                'moved_by' => $user->id,
            ]);

            $item->update([
                'stock_deducted' => false,
                'deducted_quantity' => 0,
            ]);
        }
    }

    private function catalogPrice(Product $product, string $priceType): float
    {
        $price = match ($priceType) {
            'wholesale' => (float) $product->wholesale_price,
            'retail' => (float) $product->retail_price,
            default => (float) ($product->selling_price > 0 ? $product->selling_price : $product->retail_price),
        };

        if ($price <= 0) {
            $price = (float) $product->price;
        }

        return round($price, 2);
    }

    private function checkoutFingerprint(Request $request, array $validated, array $cart, string $priceType): string
    {
        if (empty($cart) && method_exists($request, 'hasSession') && $request->hasSession()
            && $request->session()->has('last_checkout_fingerprint')) {
            return (string) $request->session()->get('last_checkout_fingerprint');
        }

        $payload = Arr::except($validated, ['idempotency_key']);
        ksort($payload);

        $normalizedCart = collect($cart)
            ->values()
            ->sortBy(function ($item) {
                return sprintf(
                    '%d-%d-%s',
                    (int) ($item['product_id'] ?? 0),
                    (int) ($item['quantity'] ?? 0),
                    (string) ($item['price'] ?? '')
                );
            })
            ->values()
            ->all();

        $fingerprintData = [
            'user_id' => $request->user()?->id,
            'session_id' => method_exists($request, 'hasSession') && $request->hasSession()
                ? $request->session()->getId()
                : null,
            'payload' => $payload,
            'cart' => $normalizedCart,
            'price_type' => $priceType,
        ];

        return hash('sha256', json_encode($fingerprintData, JSON_UNESCAPED_SLASHES));
    }

    private function acquireCheckoutRequest(Request $request, array $validated, array $cart, string $priceType): CheckoutRequest|JsonResponse
    {
        $fingerprint = $this->checkoutFingerprint($request, $validated, $cart, $priceType);
        $explicitKey = trim((string) ($request->header('Idempotency-Key') ?: ($validated['idempotency_key'] ?? '')));
        $usedExplicitKey = $explicitKey !== '';
        $idempotencyKey = $usedExplicitKey
            ? $this->normalizeIdempotencyKey($explicitKey)
            : 'auto:'.$fingerprint;

        $existing = CheckoutRequest::where('idempotency_key', $idempotencyKey)->first();

        if ($existing) {
            if ($existing->status === 'completed'
                && (hash_equals($existing->fingerprint, $fingerprint) || ($usedExplicitKey && $existing->used_explicit_key))) {
                return response()->json($existing->response_body ?? [], (int) ($existing->response_status ?? 200));
            }

            if ($existing->status === 'completed') {
                return response()->json(['message' => 'The idempotency key was already used for a different request.'], 409);
            }

            if ($existing->created_at && $existing->created_at->lt(now()->subMinutes(10))) {
                $existing->delete();
            } else {
                return response()->json(['message' => 'A checkout with this key is already in progress.'], 409);
            }
        }

        try {
            return CheckoutRequest::create([
                'idempotency_key' => $idempotencyKey,
                'fingerprint' => $fingerprint,
                'user_id' => $request->user()?->id,
                'status' => 'pending',
                'used_explicit_key' => $usedExplicitKey,
            ]);
        } catch (\Illuminate\Database\QueryException $e) {
            $existing = CheckoutRequest::where('idempotency_key', $idempotencyKey)->first();

            if ($existing && $existing->status === 'completed'
                && (hash_equals($existing->fingerprint, $fingerprint) || ($usedExplicitKey && $existing->used_explicit_key))) {
                return response()->json($existing->response_body ?? [], (int) ($existing->response_status ?? 200));
            }

            return response()->json(['message' => 'A checkout with this key is already in progress.'], 409);
        }
    }

    private function normalizeIdempotencyKey(string $key): string
    {
        $safe = preg_replace('/[^A-Za-z0-9._:-]/', '_', $key) ?: 'key';
        $hash = substr(hash('sha256', $key), 0, 12);

        return 'key:'.substr($safe, 0, 180).'-'.$hash;
    }

    private function notifyOwnerOfNewOrder(Order $order, Business $business): void
    {
        $owner = $business->user;

        if (! $owner) {
            return;
        }

        try {
            UserNotification::create([
                'user_id' => $owner->id,
                'title' => 'New order received',
                'message' => 'New order '.$order->transaction_code.' (TZS '.number_format((float) $order->total).') received for '.$business->business_name.'.',
                'type' => 'new_order',
                'link' => '/owner/orders/'.$order->id,
            ]);

            PushNotificationController::sendNotification(
                $owner,
                'You have a new order',
                'Order '.$order->transaction_code.' — TZS '.number_format((float) $order->total).' for '.$business->business_name.'.',
                ['type' => 'new_order', 'order_id' => $order->id, 'business_id' => $business->id],
            );
        } catch (\Throwable $e) {
            Log::warning('Failed to notify owner of new order: '.$e->getMessage());
        }
    }

    public function myOrders(Request $request)
    {
        $user = $request->user();

        $validated = $request->validate([
            'period' => 'sometimes|in:daily,weekly,monthly,yearly',
            'date_from' => 'nullable|date',
            'date_to' => 'nullable|date',
            'search' => 'nullable|string|max:255',
            'sort' => 'sometimes|in:newest,oldest,most_bought,least_bought',
            'per_page' => 'nullable|integer|min:1|max:100',
        ]);

        $period = $validated['period'] ?? null;
        $dateFrom = $validated['date_from'] ?? null;
        $dateTo = $validated['date_to'] ?? null;
        $sort = $validated['sort'] ?? 'newest';

        $query = Order::whereHas('customer', function ($q) use ($user) {
            $q->where('user_id', $user->id);
        });

        if ($period) {
            match ($period) {
                'daily' => $query->whereDate('created_at', now()->toDateString()),
                'weekly' => $query->whereBetween('created_at', [now()->startOfWeek(), now()->endOfWeek()]),
                'monthly' => $query->whereBetween('created_at', [now()->startOfMonth(), now()->endOfMonth()]),
                'yearly' => $query->whereBetween('created_at', [now()->startOfYear(), now()->endOfYear()]),
            };
        }

        if ($dateFrom) {
            $query->whereDate('created_at', '>=', $dateFrom);
        }
        if ($dateTo) {
            $query->whereDate('created_at', '<=', $dateTo);
        }

        if (! empty($validated['search'])) {
            $search = $validated['search'];
            $query->where(function ($q) use ($search) {
                $q->where('transaction_code', 'like', "%{$search}%")
                    ->orWhereHas('items.product', function ($pq) use ($search) {
                        $pq->where('name', 'like', "%{$search}%");
                    });
            });
        }

        if ($sort === 'most_bought') {
            $query->withCount('items')
                ->orderByDesc('items_count')
                ->orderBy('created_at', 'desc');
        } elseif ($sort === 'least_bought') {
            $query->withCount('items')
                ->orderBy('items_count')
                ->orderBy('created_at', 'desc');
        } elseif ($sort === 'oldest') {
            $query->orderBy('created_at', 'asc');
        } else {
            $query->orderBy('created_at', 'desc');
        }

        $orders = $query->with(['items.product', 'business', 'payments', 'placedBy:id,name'])
            ->paginate($validated['per_page'] ?? 15);

        return response()->json($orders);
    }

    public function show(Request $request, Order $order)
    {
        $user = $request->user();
        $isCustomer = $order->customer && $order->customer->user_id === $user->id;
        $isOwner = $user->businesses()->where('id', $order->business_id)->exists();
        $isEmployee = $user->employees()->where('business_id', $order->business_id)->exists();
        $isAdmin = $user->role === 'admin';

        if (! $isCustomer && ! $isOwner && ! $isEmployee && ! $isAdmin) {
            abort(403);
        }

        $order->load(['items.product.category', 'payments', 'business', 'customer', 'placedBy:id,name']);
        if ($isOwner || $isEmployee || $isAdmin) {
            $order->load('claimer:id,name');
        }

        return response()->json($order);
    }

    public function personalShow(Request $request, Order $order)
    {
        if (! $order->customer || $order->customer->user_id !== $request->user()->id) {
            abort(404);
        }

        $order->load(['items.product.category', 'payments', 'business', 'customer', 'placedBy:id,name']);

        return response()->json($order);
    }

    public function ownerOrders(Request $request)
    {
        $user = $request->user();

        $validated = $request->validate([
            'business_id' => 'sometimes|nullable|integer',
            'customer_id' => 'sometimes|nullable|integer',
            'status' => 'sometimes|nullable|in:pending,confirmed,completed,cancelled',
            'payment_status' => 'sometimes|nullable|in:pending,paid,partial,failed,refunded',
            'date_from' => 'sometimes|nullable|date',
            'date_to' => 'sometimes|nullable|date',
            'per_page' => 'sometimes|nullable|integer|max:200',
        ]);

        $businessIds = $user->businesses()->pluck('id');

        $query = Order::whereIn('business_id', $businessIds)
            ->with(['customer', 'items.product', 'claimer:id,name', 'placedBy:id,name']);

        if (! empty($validated['business_id'])) {
            $query->where('business_id', $validated['business_id']);
        }

        if (! empty($validated['customer_id'])) {
            $query->where('customer_id', $validated['customer_id']);
        }

        if (! empty($validated['status'])) {
            $query->where('status', $validated['status']);
        }

        if (! empty($validated['payment_status'])) {
            $query->where('payment_status', $validated['payment_status']);
        }

        if (! empty($validated['date_from'])) {
            $query->whereDate('created_at', '>=', $validated['date_from']);
        }

        if (! empty($validated['date_to'])) {
            $query->whereDate('created_at', '<=', $validated['date_to']);
        }

        $orders = $query->orderBy('created_at', 'desc')
            ->paginate($validated['per_page'] ?? 15);

        return response()->json($orders);
    }

    public function ownerOrderStats(Request $request)
    {
        $user = $request->user();

        $validated = $request->validate([
            'business_id' => 'sometimes|nullable|integer',
        ]);

        $businessIds = $user->businesses()->pluck('id');

        $base = Order::whereIn('business_id', $businessIds);
        if (! empty($validated['business_id'])) {
            $base->where('business_id', $validated['business_id']);
        }

        return response()->json([
            'total' => (clone $base)->count(),
            'pending' => (clone $base)->where('status', 'pending')->count(),
            'confirmed' => (clone $base)->where('status', 'confirmed')->count(),
            'completed' => (clone $base)->where('status', 'completed')->count(),
            'cancelled' => (clone $base)->where('status', 'cancelled')->count(),
            'revenue' => (float) (clone $base)->where('status', '!=', 'cancelled')->sum('total'),
        ]);
    }

    public function employeeOrders(Request $request)
    {
        $user = $request->user();

        $businessIds = $user->employees()->pluck('business_id');

        $orders = Order::whereIn('business_id', $businessIds)
            ->with(['customer', 'items.product', 'claimer:id,name', 'placedBy:id,name'])
            ->orderBy('created_at', 'desc')
            ->paginate($request->per_page ?? 100);

        return response()->json($orders);
    }

    public function verify(Request $request)
    {
        $user = $request->user();

        if ($request->filled('transaction_code')) {
            $validated = $request->validate([
                'transaction_code' => 'required|string|exists:orders,transaction_code',
                'customer_name' => 'required|string|max:255',
                'customer_code' => 'nullable|string|max:255',
                'amount' => 'required|numeric|min:0',
            ]);

            $order = Order::where('transaction_code', $validated['transaction_code'])
                ->with(['business', 'items.product'])
                ->firstOrFail();

            $amount = (float) $validated['amount'];
        } elseif ($orderId = $request->route('order')) {
            $order = Order::with(['business', 'items.product'])->find($orderId);

            if (! $order) {
                return response()->json(['message' => 'Order not found.'], 404);
            }

            $amount = (float) $order->total;
        } else {
            return response()->json(['message' => 'Transaction code is required.'], 422);
        }

        $businessIds = $user->businesses()->pluck('id');
        $employeeBusinessIds = $user->employees()->pluck('business_id');

        $allowedIds = $businessIds->merge($employeeBusinessIds)->unique();

        if (! $allowedIds->contains($order->business_id)) {
            return response()->json(['message' => __('You do not have permission to confirm this order.')], 403);
        }

        if ($order->status === 'completed') {
            return response()->json(['message' => __('This order has already been confirmed.')], 422);
        }

        if ($request->filled('transaction_code') && $amount !== (float) $order->total) {
            return response()->json([
                'message' => __('The amount does not match the order total. It should be :amount', ['amount' => number_format($order->total, 2)]),
                'expected' => $order->total,
                'provided' => $validated['amount'],
            ], 422);
        }

        DB::beginTransaction();

        try {
            $order->update([
                'status' => 'completed',
                'payment_status' => 'paid',
                'processed_by' => $user->id,
            ]);

            $order->payments()->update([
                'status' => 'confirmed',
                'received_by' => $user->id,
            ]);

            DB::commit();

            $order->load(['items.product', 'payments', 'customer', 'business']);

            return response()->json([
                'message' => 'Agizo limethibitishwa.',
                'order' => $order,
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('Order verification failed: '.$e->getMessage(), ['trace' => $e->getTraceAsString()]);

            return response()->json(['message' => 'Hitilafu wakati wa kuthibitisha agizo.'], 500);
        }
    }

    /** Delivery fee and distance for one shop's order, worked out on the server (never trusted from the client). */
    private function deliveryFieldsFor(array $validated, $business): array
    {
        if (empty($validated['delivery_requested'])) {
            return [];
        }

        $fares = app(\App\Services\DeliveryFareService::class);
        $rate = $fares->rateFor($validated['delivery_vehicle_type'] ?? null);
        $load = $validated['delivery_load_size'] ?? null;
        $pickup = $business ? $fares->businessPoint($business) : null;
        $km = $pickup ? $fares->roadKm($pickup['lat'], $pickup['lng'], (float) $validated['delivery_latitude'], (float) $validated['delivery_longitude']) : null;

        return [
            'delivery_requested' => true,
            'delivery_vehicle_type' => $rate?->vehicle_type,
            'delivery_load_size' => $load,
            'delivery_latitude' => (float) $validated['delivery_latitude'],
            'delivery_longitude' => (float) $validated['delivery_longitude'],
            'delivery_fee' => $rate ? $fares->fare($rate, $km ?? 0) : null,
            'delivery_distance_km' => $km,
        ];
    }

    public function updateStatus(Request $request, Order $order)
    {
        $validated = $request->validate([
            'status' => 'required|in:pending,confirmed,completed,cancelled',
        ]);

        $user = $request->user();
        $businessIds = $user->businesses()->pluck('id');
        $employeeBusinessIds = $user->employees()->pluck('business_id');

        $allowedIds = $businessIds->merge($employeeBusinessIds)->unique();

        if (! $allowedIds->contains($order->business_id)) {
            return response()->json(['message' => __('You do not have permission to change this order\'s status.')], 403);
        }

        if ($order->status === 'completed' || $order->status === 'cancelled') {
            return response()->json(['message' => __('The order cannot be changed because it is already completed.')], 422);
        }

        $order->update(['status' => $validated['status']]);

        if ($validated['status'] === 'cancelled') {
            $order->update(['payment_status' => 'unpaid']);
            $this->restoreDeductedStock($order, $user);
            $order->payments()->update(['status' => 'failed']);
        }

        // The customer asked for delivery at checkout: once the shop confirms, call the nearest driver.
        if ($validated['status'] === 'confirmed' && $order->delivery_requested && $order->delivery_vehicle_type) {
            try {
                app(\App\Services\DeliveryRequestService::class)
                    ->forOrder($order->fresh(), $order->customer?->user, $order->delivery_vehicle_type);
            } catch (\Throwable $e) {
                Log::warning('Auto driver request failed', ['order' => $order->id, 'error' => $e->getMessage()]);
            }
        }

        if ($validated['status'] === 'completed') {
            $order->update(['payment_status' => 'paid', 'processed_by' => $user->id]);
            $order->payments()->update(['status' => 'confirmed', 'received_by' => $user->id]);
        }

        $statusNotifications = [
            'confirmed' => ['Order confirmed', "Agizo lako {$order->transaction_code} limethibitishwa."],
            'shipped' => ['Order is on the way', "Agizo lako {$order->transaction_code} liko njiani kwenda kwako."],
            'delivered' => ['Order delivered', "Agizo lako {$order->transaction_code} limefika salama."],
        ];

        if (isset($statusNotifications[$validated['status']]) && $order->customer && $order->customer->user) {
            [$title, $body] = $statusNotifications[$validated['status']];

            PushNotificationController::sendNotification($order->customer->user, $title, $body, [
                'type' => 'order_status',
                'order_id' => $order->id,
                'transaction_code' => $order->transaction_code,
                'status' => $validated['status'],
            ]);
        }

        $order->load(['items.product', 'payments']);

        return response()->json([
            'message' => 'Hali ya agizo imebadilishwa.',
            'order' => $order,
        ]);
    }

    public function cancelOrder(Request $request, Order $order)
    {
        $user = $request->user();
        $isCustomer = $order->customer && $order->customer->user_id === $user->id;

        if (! $isCustomer) {
            abort(403);
        }

        if (! in_array($order->status, ['pending', 'confirmed'])) {
            return response()->json(['message' => 'Order cannot be cancelled at this stage.'], 422);
        }

        DB::beginTransaction();
        try {
            $order->update(['status' => 'cancelled', 'payment_status' => 'unpaid']);
            $this->restoreDeductedStock($order, $user);
            $order->payments()->update(['status' => 'failed']);

            DB::commit();

            return response()->json(['message' => 'Order cancelled successfully.']);
        } catch (\Exception $e) {
            DB::rollBack();

            return response()->json(['message' => 'Failed to cancel order.'], 500);
        }
    }

    public function reorder(Request $request, Order $order)
    {
        $user = $request->user();
        $isCustomer = $order->customer && $order->customer->user_id === $user->id;

        if (! $isCustomer) {
            abort(403);
        }

        $cart = $request->session()->get('cart', []);
        $order->load('items.product');

        foreach ($order->items as $item) {
            if ($item->product && $item->product->is_published && $item->product->quantity >= $item->quantity) {
                $key = 'reorder_'.$item->product_id.'_'.now()->timestamp;
                $cart[$key] = [
                    'product_id' => $item->product_id,
                    'quantity' => $item->quantity,
                    'price' => $item->unit_price,
                ];
            }
        }

        $request->session()->put('cart', $cart);

        return response()->json([
            'message' => 'Items added to cart.',
            'cart_count' => count($cart),
        ]);
    }
}
