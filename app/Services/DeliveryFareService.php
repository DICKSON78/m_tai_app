<?php

namespace App\Services;

use App\Models\Business;
use App\Models\Delivery;
use App\Models\DeliveryRate;
use App\Models\Transporter;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Uber-style fares: base fare + price per road kilometre for each vehicle type.
 * Road distance is estimated from the straight line (×1.3, a city average) so a
 * quote never depends on an outside routing service.
 */
class DeliveryFareService
{
    public const ROAD_FACTOR = 1.3;

    /** Average city speed used for pickup ETAs (km/h). */
    public const CITY_KMH = 25;

    /**
     * How big the customer's load is. The customer says it; each vehicle carries
     * loads up to its own size, so a big load never goes on a boda.
     */
    public const LOAD_SIZES = [
        'small' => ['rank' => 1, 'label' => 'Small', 'hint' => 'Fits in a bag or small box · up to 20 kg'],
        'medium' => ['rank' => 2, 'label' => 'Medium', 'hint' => 'A few boxes or sacks · up to 100 kg'],
        'large' => ['rank' => 3, 'label' => 'Large', 'hint' => 'Many boxes, furniture, appliances · up to 1 tonne'],
        'bulk' => ['rank' => 4, 'label' => 'Bulk', 'hint' => 'Very heavy or bulk goods · over 1 tonne'],
    ];

    /** The biggest load each vehicle takes, and what that means in plain words. */
    public const VEHICLE_CAPACITY = [
        'bicycle' => ['max' => 'small', 'capacity' => 'Up to 10 kg · small parcels'],
        'motorcycle' => ['max' => 'small', 'capacity' => 'Up to 20 kg · bags and small boxes'],
        'tuktuk' => ['max' => 'medium', 'capacity' => 'Up to 150 kg · boxes and sacks'],
        'car' => ['max' => 'medium', 'capacity' => 'Up to 100 kg · boxes and bags'],
        'pickup' => ['max' => 'large', 'capacity' => 'Up to 1 tonne · furniture and bulk boxes'],
        'truck' => ['max' => 'bulk', 'capacity' => 'Several tonnes · heavy and bulk cargo'],
    ];

    public static function loadSizeKeys(): array
    {
        return array_keys(self::LOAD_SIZES);
    }

    /** Whether a vehicle can take a load of this size (unknown vehicles/sizes are allowed). */
    public static function fits(?string $vehicleType, ?string $loadSize): bool
    {
        $max = self::VEHICLE_CAPACITY[$vehicleType]['max'] ?? null;
        if (! $max || ! $loadSize || ! isset(self::LOAD_SIZES[$loadSize])) {
            return true;
        }

        return self::LOAD_SIZES[$max]['rank'] >= self::LOAD_SIZES[$loadSize]['rank'];
    }

    /** "A Boda Boda can't carry a large load. Choose: Pickup, Truck." */
    public function tooSmallMessage(string $vehicleType, string $loadSize): string
    {
        $fitting = $this->rates()->filter(fn (DeliveryRate $r) => self::fits($r->vehicle_type, $loadSize))->pluck('label')->implode(', ');
        $label = $this->rateFor($vehicleType)?->label ?? $vehicleType;

        return __(':vehicle can\'t carry a :size load. Choose: :fitting.', [
            'vehicle' => $label,
            'size' => strtolower(self::LOAD_SIZES[$loadSize]['label'] ?? $loadSize),
            'fitting' => $fitting ?: '-',
        ]);
    }

    public function __construct(private DeliveryDispatchService $dispatch)
    {
    }

    /** @return Collection<int, DeliveryRate> */
    public function rates(): Collection
    {
        return DeliveryRate::where('is_active', true)->orderBy('sort')->orderBy('id')->get();
    }

    public function rateFor(?string $vehicleType): ?DeliveryRate
    {
        return $vehicleType ? DeliveryRate::where('vehicle_type', $vehicleType)->where('is_active', true)->first() : null;
    }

    public function roadKm(float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        return round($this->dispatch->distanceKm($lat1, $lng1, $lat2, $lng2) * self::ROAD_FACTOR, 1);
    }

    /** Fare rounded up to the next 100 TZS. */
    public function fare(DeliveryRate $rate, float $km): float
    {
        return (float) (ceil(($rate->base_fare + $rate->per_km * max(0, $km)) / 100) * 100);
    }

    /**
     * Every active vehicle type with its fare, how many online drivers of that type are
     * near the pickup, and how long the closest one needs to reach it.
     */
    public function quote(array $pickup, array $destination, ?string $loadSize = null): array
    {
        $km = $this->roadKm($pickup['lat'], $pickup['lng'], $destination['lat'], $destination['lng']);

        $online = Transporter::where('is_active', true)->where('is_online', true)
            ->whereNotNull('latitude')->whereNotNull('longitude')
            ->get(['id', 'vehicle_type', 'latitude', 'longitude']);

        $options = $this->rates()->map(function (DeliveryRate $rate) use ($km, $online, $pickup, $loadSize) {
            $near = $online
                ->where('vehicle_type', $rate->vehicle_type)
                ->map(fn ($t) => $this->dispatch->distanceKm($pickup['lat'], $pickup['lng'], (float) $t->latitude, (float) $t->longitude))
                ->filter(fn ($d) => $d <= DeliveryDispatchService::MAX_RADIUS_KM)
                ->sort()->values();

            return [
                'vehicle_type' => $rate->vehicle_type,
                'label' => $rate->label,
                'fare' => $this->fare($rate, $km),
                'drivers_nearby' => $near->count(),
                'pickup_eta_minutes' => $near->isEmpty() ? null
                    : (int) max(1, round(($near->first() * self::ROAD_FACTOR) / self::CITY_KMH * 60)),
                'max_load' => self::VEHICLE_CAPACITY[$rate->vehicle_type]['max'] ?? null,
                'capacity' => self::VEHICLE_CAPACITY[$rate->vehicle_type]['capacity'] ?? null,
                'fits' => self::fits($rate->vehicle_type, $loadSize),
            ];
        })->values()->all();

        // Best match: the cheapest vehicle that can take the load.
        $recommended = $loadSize
            ? collect($options)->where('fits', true)->sortBy('fare')->first()['vehicle_type'] ?? null
            : null;

        return [
            'load_size' => $loadSize,
            'recommended' => $recommended,
            'load_sizes' => collect(self::LOAD_SIZES)->map(fn ($v, $k) => ['key' => $k, 'label' => $v['label'], 'hint' => $v['hint']])->values()->all(),
            'distance_km' => $km,
            'eta_minutes' => (int) max(1, round($km / self::CITY_KMH * 60)),
            'currency' => 'TZS',
            'options' => $options,
        ];
    }

    /**
     * Where a shop's goods are collected. Uses the saved pin; otherwise looks the shop's
     * public address up once (OpenStreetMap) and saves it.
     */
    public function businessPoint(Business $business): ?array
    {
        if ($business->latitude !== null && $business->longitude !== null) {
            return ['lat' => (float) $business->latitude, 'lng' => (float) $business->longitude];
        }

        $address = $this->businessAddress($business);
        if ($address === '') {
            return null;
        }

        $hit = Cache::remember('geocode:'.md5($address), now()->addDays(30), function () use ($address) {
            try {
                $res = Http::timeout(6)
                    ->withHeaders(['User-Agent' => 'M-TAI/1.0 (delivery quotes)', 'Accept' => 'application/json'])
                    ->get('https://nominatim.openstreetmap.org/search', [
                        'format' => 'json', 'limit' => 1, 'countrycodes' => 'tz', 'q' => $address,
                    ]);
                $first = $res->ok() ? ($res->json()[0] ?? null) : null;

                return $first ? ['lat' => (float) $first['lat'], 'lng' => (float) $first['lon']] : false;
            } catch (\Throwable $e) {
                Log::info('Shop geocode failed', ['error' => $e->getMessage()]);

                return false;
            }
        });

        if (! $hit) {
            return null;
        }

        $business->forceFill(['latitude' => $hit['lat'], 'longitude' => $hit['lng']])->save();

        return $hit;
    }

    public function businessAddress(Business $business): string
    {
        return collect([$business->street, $business->ward, $business->district, $business->region])
            ->map(fn ($p) => trim((string) $p))
            ->filter(fn ($p) => $p !== '' && $p !== '-')
            ->unique()
            ->implode(', ');
    }

    public function vehicleLabel(?string $vehicleType): ?string
    {
        if (! $vehicleType) {
            return null;
        }

        return DeliveryRate::where('vehicle_type', $vehicleType)->value('label') ?? ucfirst($vehicleType);
    }

    /** Average of a driver's rated deliveries (0 when none). */
    public function refreshDriverRating(Transporter $transporter): void
    {
        $avg = Delivery::where('transporter_id', $transporter->id)->whereNotNull('rating')->avg('rating');
        $transporter->forceFill(['ratings' => $avg ? round((float) $avg, 2) : 0])->save();
    }
}
