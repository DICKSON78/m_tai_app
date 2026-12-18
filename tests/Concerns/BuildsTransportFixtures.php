<?php

namespace Tests\Concerns;

use App\Models\Business;
use App\Models\Customer;
use App\Models\Delivery;
use App\Models\Transporter;
use App\Models\User;

trait BuildsTransportFixtures
{
    protected User $owner;

    protected Business $business;

    protected User $customerUser;

    protected Customer $customer;

    protected User $admin;

    protected function buildTransportFixtures(): void
    {
        $this->owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $this->business = Business::factory()->create(['user_id' => $this->owner->id]);
        $this->customerUser = User::factory()->create(['role' => 'customer', 'is_active' => true]);
        $this->customer = Customer::create([
            'business_id' => $this->business->id,
            'user_id' => $this->customerUser->id,
            'full_name' => 'Buyer One',
            'phone' => '0711000001',
            'customer_code' => 'CUS-'.rand(1000, 9999),
        ]);
        $this->admin = User::factory()->create(['role' => 'admin', 'is_active' => true]);
    }

    /** @return array{0: User, 1: Transporter} */
    protected function makeTransporterUser(string $name = 'Trans One', array $extra = []): array
    {
        $user = User::factory()->create(['role' => 'transporter', 'is_active' => true]);
        $transporter = Transporter::create(array_merge([
            'user_id' => $user->id,
            'full_name' => $name,
            'phone' => '0755'.rand(100000, 999999),
            'vehicle_type' => 'lorry',
            'plate_number' => 'T'.rand(100, 999).'ABC',
            'is_active' => true,
            'is_online' => true,
        ], $extra));

        return [$user, $transporter];
    }

    protected function makeDelivery(array $extra = []): Delivery
    {
        return Delivery::create(array_merge([
            'business_id' => $this->business->id,
            'customer_id' => $this->customer->id,
            'goods_category' => 'sealed',
            'item_description' => 'Box',
            'quantity' => 1,
            'pickup_location' => 'Kariakoo',
            'destination' => 'Arusha',
            'offered_price' => 50000,
            'status' => 'pending',
        ], $extra));
    }
}
