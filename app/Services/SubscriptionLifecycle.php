<?php

namespace App\Services;

use App\Models\Business;
use App\Models\Subscription;
use Carbon\CarbonImmutable;

/**
 * Requirements §9–10 / D-17 subscription lifecycle, in one place.
 *
 *   ACTIVE  — paid, before/at end_date
 *   GRACE   — after end_date, within 7 days (EAT, cutoff 23:59:59)
 *   WARNING — last 3 days before dormancy (customers see a closure notice)
 *   DORMANT — grace ended, or stored status expired/suspended/cancelled
 *
 * A business without any subscription record is treated as ACTIVE
 * (backward compatible with the existing read-only middleware).
 */
class SubscriptionLifecycle
{
    public const TIMEZONE = 'Africa/Dar_es_Salaam';

    public const GRACE_DAYS = 7;

    public const WARNING_DAYS = 3;

    /** @var array<int, Subscription|null> */
    private array $latest = [];

    public function latestFor(int $businessId): ?Subscription
    {
        if (! array_key_exists($businessId, $this->latest)) {
            $this->latest[$businessId] = Subscription::where('business_id', $businessId)
                ->orderByDesc('end_date')
                ->orderByDesc('id')
                ->first();
        }

        return $this->latest[$businessId];
    }

    /**
     * @return array{state: string, dormant_at: ?CarbonImmutable, end_date: ?string}
     */
    public function stateFor(Business|int $business): array
    {
        $businessId = $business instanceof Business ? $business->id : $business;

        return $this->stateFromSubscription($this->latestFor($businessId));
    }

    /**
     * @return array{state: string, dormant_at: ?CarbonImmutable, end_date: ?string}
     */
    public function stateFromSubscription(?Subscription $subscription): array
    {
        if (! $subscription) {
            return ['state' => 'active', 'dormant_at' => null, 'end_date' => null];
        }

        $status = strtolower((string) $subscription->status);
        $endDate = $subscription->end_date?->format('Y-m-d');

        if (in_array($status, ['suspended', 'cancelled', 'expired'], true)) {
            return ['state' => 'dormant', 'dormant_at' => null, 'end_date' => $endDate];
        }

        if (! $endDate) {
            return ['state' => 'active', 'dormant_at' => null, 'end_date' => null];
        }

        $now = CarbonImmutable::now(self::TIMEZONE);
        $dueCutoff = CarbonImmutable::parse($endDate, self::TIMEZONE)->endOfDay();
        $dormantAt = $dueCutoff->addDays(self::GRACE_DAYS);

        if ($now->greaterThan($dormantAt)) {
            $state = 'dormant';
        } elseif ($now->greaterThanOrEqualTo($dormantAt->subDays(self::WARNING_DAYS))) {
            $state = 'warning';
        } elseif ($now->greaterThan($dueCutoff)) {
            $state = 'grace';
        } else {
            $state = 'active';
        }

        return ['state' => $state, 'dormant_at' => $dormantAt, 'end_date' => $endDate];
    }

    public function isDormant(Business|int $business): bool
    {
        return $this->stateFor($business)['state'] === 'dormant';
    }

    /**
     * IDs of businesses whose storefront must be hidden (DORMANT).
     *
     * @return array<int, int>
     */
    public function dormantBusinessIds(): array
    {
        $latest = [];
        foreach (Subscription::orderBy('end_date')->orderBy('id')->get(['id', 'business_id', 'status', 'end_date']) as $sub) {
            $latest[$sub->business_id] = $sub;
        }

        $ids = [];
        foreach ($latest as $businessId => $sub) {
            $this->latest[$businessId] = $sub;
            if ($this->stateFromSubscription($sub)['state'] === 'dormant') {
                $ids[] = (int) $businessId;
            }
        }

        return $ids;
    }

    /**
     * Customer-facing closure notice for the WARNING window (Requirements §10):
     * an actual date/time, not just "3 days".
     *
     * @return array{dormant_at: string, dormant_at_display: string, message: string, message_sw: string}|null
     */
    public function closureNotice(Business|int $business): ?array
    {
        $state = $this->stateFor($business);
        if ($state['state'] !== 'warning' || ! $state['dormant_at']) {
            return null;
        }

        $display = $state['dormant_at']->format('d M Y, H:i').' EAT';

        return [
            'dormant_at' => $state['dormant_at']->toIso8601String(),
            'dormant_at_display' => $display,
            'message' => "This shop may become temporarily unavailable for administrative reasons from {$display}. Order processing could be affected.",
            'message_sw' => "Duka hili linaweza kufungwa kwa muda kwa sababu za kiutawala kuanzia {$display}. Uchakataji wa oda unaweza kuathirika.",
        ];
    }
}
