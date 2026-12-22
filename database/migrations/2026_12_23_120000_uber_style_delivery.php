<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Uber-style delivery: fares from distance and vehicle (admin-set rates), the customer
 * asks for delivery at checkout, the shop requests a driver for an order, cancel and rate.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('delivery_rates', function (Blueprint $table) {
            $table->id();
            $table->string('vehicle_type', 30)->unique();
            $table->string('label', 60);
            $table->decimal('base_fare', 12, 2);
            $table->decimal('per_km', 12, 2);
            $table->boolean('is_active')->default(true);
            $table->unsignedSmallInteger('sort')->default(0);
            $table->timestamps();
        });

        $now = now();
        DB::table('delivery_rates')->insert([
            ['vehicle_type' => 'motorcycle', 'label' => 'Boda boda', 'base_fare' => 1000, 'per_km' => 500, 'sort' => 1],
            ['vehicle_type' => 'tuktuk', 'label' => 'Bajaji', 'base_fare' => 1500, 'per_km' => 700, 'sort' => 2],
            ['vehicle_type' => 'car', 'label' => 'Car', 'base_fare' => 3000, 'per_km' => 1000, 'sort' => 3],
            ['vehicle_type' => 'pickup', 'label' => 'Pickup', 'base_fare' => 5000, 'per_km' => 1500, 'sort' => 4],
            ['vehicle_type' => 'truck', 'label' => 'Truck (Lori)', 'base_fare' => 15000, 'per_km' => 3000, 'sort' => 5],
            ['vehicle_type' => 'bicycle', 'label' => 'Bicycle', 'base_fare' => 500, 'per_km' => 300, 'sort' => 6],
        ]);
        DB::table('delivery_rates')->update(['is_active' => true, 'created_at' => $now, 'updated_at' => $now]);

        Schema::table('deliveries', function (Blueprint $table) {
            $table->string('vehicle_type', 30)->nullable()->after('offered_price');
            $table->decimal('distance_km', 8, 2)->nullable()->after('vehicle_type');
            $table->unsignedBigInteger('requested_by')->nullable()->after('distance_km');
            $table->unsignedTinyInteger('rating')->nullable();
            $table->string('rating_comment', 500)->nullable();
            $table->timestamp('rated_at')->nullable();
            $table->timestamp('cancelled_at')->nullable();
            $table->string('cancel_reason', 255)->nullable();
        });

        Schema::table('orders', function (Blueprint $table) {
            $table->boolean('delivery_requested')->default(false)->after('delivery_address');
            $table->string('delivery_vehicle_type', 30)->nullable()->after('delivery_requested');
            $table->decimal('delivery_latitude', 10, 7)->nullable()->after('delivery_vehicle_type');
            $table->decimal('delivery_longitude', 10, 7)->nullable()->after('delivery_latitude');
            $table->decimal('delivery_fee', 12, 2)->nullable()->after('delivery_longitude');
            $table->decimal('delivery_distance_km', 8, 2)->nullable()->after('delivery_fee');
        });

        Schema::table('businesses', function (Blueprint $table) {
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('businesses', fn (Blueprint $t) => $t->dropColumn(['latitude', 'longitude']));
        Schema::table('orders', fn (Blueprint $t) => $t->dropColumn([
            'delivery_requested', 'delivery_vehicle_type', 'delivery_latitude', 'delivery_longitude', 'delivery_fee', 'delivery_distance_km',
        ]));
        Schema::table('deliveries', fn (Blueprint $t) => $t->dropColumn([
            'vehicle_type', 'distance_km', 'requested_by', 'rating', 'rating_comment', 'rated_at', 'cancelled_at', 'cancel_reason',
        ]));
        Schema::dropIfExists('delivery_rates');
    }
};
