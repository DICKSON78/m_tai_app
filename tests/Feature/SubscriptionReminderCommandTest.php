<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\Subscription;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

class SubscriptionReminderCommandTest extends TestCase
{
    use RefreshDatabase;

    public function test_subscription_reminder_command_runs_for_due_cases(): void
    {
        Cache::flush();
        $owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $business = Business::factory()->create(['user_id' => $owner->id]);

        Subscription::create([
            'business_id' => $business->id,
            'user_id' => $owner->id,
            'plan' => 'basic',
            'amount' => 10000,
            'status' => 'active',
            'start_date' => now()->subDays(27)->toDateString(),
            'end_date' => now()->addDays(3)->toDateString(),
        ]);

        $this->artisan('subscriptions:send-reminders')
            ->expectsOutput('Subscription reminders sent: 1')
            ->assertExitCode(0);
    }
}
