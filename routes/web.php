<?php

use App\Models\Business;
use Illuminate\Support\Facades\Route;

// Public shared shop entry with dynamic Open Graph preview metadata
Route::get('/marketplace/{businessId}', function (string $businessId) {
    $business = Business::where('id', $businessId)
        ->where('status', 'active')
        ->where('is_published', true)
        ->first();
    if ($business && app(\App\Services\SubscriptionLifecycle::class)->isDormant($business)) {
        $business = null;
    }

    $descriptionParts = $business
        ? array_filter([
            $business->business_category ?: $business->business_type,
            $business->district,
            $business->region,
        ])
        : [];

    $og = [
        'title' => $business ? "{$business->business_name} — M-TAI" : 'Shop Unavailable — M-TAI',
        'description' => $business
            ? ($descriptionParts ? implode(' · ', $descriptionParts).' — Browse products and order on M-TAI.' : 'Browse products and order on M-TAI.')
            : 'This M-TAI shop is currently unavailable.',
        'image' => $business?->logo_url ?: url('/icons/icon-192x192.png?v=2'),
        'url' => url("/marketplace/{$businessId}"),
    ];

    return view('app', ['og' => $og]);
})->whereNumber('businessId');

// Shop QR / Shop Code entry: /shop/TDX209837 opens that shop's public page.
Route::get('/shop/{code}', function (string $code) {
    $business = Business::findByCode($code);

    return $business ? redirect("/marketplace/{$business->id}") : redirect('/marketplace');
})->where('code', '[A-Za-z0-9-]+');

// SPA - serve the React app for all routes
Route::get('/login', function () {
    return view('app');
})->name('login');

Route::get('/{any?}', function () {
    return view('app');
})->where('any', '.*');
