<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // Per-request cache of the latest subscription per business.
        $this->app->scoped(\App\Services\SubscriptionLifecycle::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // DomPDF caches the Poppins font metrics here. The folder is
        // git-ignored, so a fresh deploy lacks it and every PDF fails.
        $fontDir = storage_path('fonts');
        if (! is_dir($fontDir)) {
            @mkdir($fontDir, 0775, true);
        }

        RateLimiter::for('login', function (Request $request) {
            return Limit::perMinute(5)->by($request->input('login') . '|' . $request->ip());
        });

        RateLimiter::for('otp', function (Request $request) {
            return Limit::perMinute(10)->by($request->input('challenge') . '|' . $request->ip());
        });

        RateLimiter::for('register', function (Request $request) {
            return Limit::perMinute(3)->by($request->ip());
        });

        if (env('RUN_MIGRATIONS') === 'true') {
            $tables = ['orders', 'customers', 'expenses'];
            foreach ($tables as $table) {
                try {
                    $columns = DB::select("SHOW COLUMNS FROM `$table` LIKE 'deleted_at'");
                    if (empty($columns)) {
                        DB::statement("ALTER TABLE `$table` ADD COLUMN `deleted_at` timestamp NULL DEFAULT NULL");
                        DB::statement("ALTER TABLE `$table` ADD INDEX `{$table}_deleted_at_index` (`deleted_at`)");
                    }
                } catch (\Throwable $e) {
                    // Table might not exist yet, skip
                }
            }
        }
    }
}
