<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::command('subscriptions:send-reminders')->dailyAt('08:00');
Schedule::command('products:sweep-out-of-stock')->hourly();
// Uber-style dispatch: move expired offers on and re-offer waiting requests.
Schedule::command('deliveries:dispatch')->everyMinute()->withoutOverlapping();
