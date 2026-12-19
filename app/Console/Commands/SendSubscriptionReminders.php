<?php

namespace App\Console\Commands;

use App\Http\Controllers\Api\PushNotificationController;
use App\Models\Subscription;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;

#[Signature('subscriptions:send-reminders')]
#[Description('Send subscription renewal reminders (D-17: before due, due day, day 2, day 6).')]
class SendSubscriptionReminders extends Command
{
    public function handle(): int
    {
        $today = now()->startOfDay();
        $sent = 0;

        $subscriptions = Subscription::with(['business:id,business_name,user_id', 'business.user:id,name'])
            ->whereIn('status', ['active', 'expired'])
            ->whereNotNull('end_date')
            ->get();

        foreach ($subscriptions as $sub) {
            $end = $sub->end_date?->copy()->startOfDay();
            if (!$end) continue;

            $days = (int) $today->diffInDays($end, false); // positive = days until due
            $type = null;
            $title = null;
            $body = null;

            if ($days === 3) {
                $type = 'before_due';
                $title = 'Subscription renewal reminder';
                $body = __('The subscription for :name ends on :date. Please prepare payment.', ['name' => $sub->business?->business_name, 'date' => $end->toDateString()]);
            } elseif ($days === 0) {
                $type = 'due_today';
                $title = 'Subscription due today';
                $body = __('The subscription for :name ends today. Pay to keep using the service without interruption.', ['name' => $sub->business?->business_name]);
            } elseif ($days === -2) {
                $type = 'grace_day_2';
                $title = 'Subscription overdue (grace period)';
                $body = __('The subscription for :name has ended. You are in the 7-day grace period. Pay before it ends.', ['name' => $sub->business?->business_name]);
            } elseif ($days === -6) {
                $type = 'grace_day_6';
                $title = 'Subscription grace ending soon';
                $body = __('Tomorrow is the last grace day for :name. After that the account becomes read-only until payment.', ['name' => $sub->business?->business_name]);
            }

            if (!$type) continue;

            $cacheKey = "sub-reminder:{$sub->id}:{$type}:{$today->toDateString()}";
            if (Cache::has($cacheKey)) continue;

            $user = $sub->business?->user;
            if (!$user) continue;

            PushNotificationController::sendNotification($user, $title, $body, [
                'type' => 'subscription_reminder',
                'subscription_id' => $sub->id,
                'business_id' => $sub->business_id,
                'reminder' => $type,
            ]);

            Cache::put($cacheKey, true, now()->addHours(30));
            $sent++;
        }

        $this->info("Subscription reminders sent: {$sent}");
        return self::SUCCESS;
    }
}
