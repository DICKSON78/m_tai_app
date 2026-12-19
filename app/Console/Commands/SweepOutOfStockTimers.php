<?php

namespace App\Console\Commands;

use App\Models\Product;
use Illuminate\Console\Command;

/**
 * Create Order §8 safety net: some stock writes use query-builder updates
 * that skip model events. Start/clear the out-of-stock timer for those.
 */
class SweepOutOfStockTimers extends Command
{
    protected $signature = 'products:sweep-out-of-stock';

    protected $description = 'Start or clear the 30-day out-of-stock visibility timer';

    public function handle(): int
    {
        $started = Product::where('quantity', '<=', 0)->whereNull('out_of_stock_since')->update(['out_of_stock_since' => now()]);
        $cleared = Product::where('quantity', '>', 0)->whereNotNull('out_of_stock_since')->update(['out_of_stock_since' => null]);
        $this->info("Timers started: {$started}, cleared: {$cleared}");

        return self::SUCCESS;
    }
}
