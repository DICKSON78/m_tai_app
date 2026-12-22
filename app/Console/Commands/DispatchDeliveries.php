<?php

namespace App\Console\Commands;

use App\Models\Delivery;
use App\Services\DeliveryDispatchService;
use Illuminate\Console\Command;

/**
 * Keeps waiting delivery requests moving even when no app is open: offers that ran
 * out go to the next nearest driver, and unassigned requests are offered again.
 */
class DispatchDeliveries extends Command
{
    protected $signature = 'deliveries:dispatch';

    protected $description = 'Re-offer expired and waiting delivery requests to the nearest online drivers';

    public function handle(DeliveryDispatchService $dispatch): int
    {
        $dispatch->expireStaleOffers(true);

        $offered = 0;
        Delivery::where('status', 'pending')
            ->whereNull('transporter_id')
            ->where('created_at', '>=', now()->subDays(2))
            ->orderBy('created_at')
            ->limit(100)
            ->get()
            ->each(function (Delivery $delivery) use ($dispatch, &$offered) {
                if ($dispatch->offer($delivery)) {
                    $offered++;
                }
            });

        $this->info("Offered {$offered} waiting request(s).");

        return self::SUCCESS;
    }
}
