<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** How big the customer's load is (small/medium/large/bulk), so only a vehicle that can carry it is sent. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            if (! Schema::hasColumn('orders', 'delivery_load_size')) {
                $table->string('delivery_load_size', 20)->nullable()->after('delivery_vehicle_type');
            }
        });
        Schema::table('deliveries', function (Blueprint $table) {
            if (! Schema::hasColumn('deliveries', 'load_size')) {
                $table->string('load_size', 20)->nullable()->after('vehicle_type');
            }
        });
    }

    public function down(): void
    {
        Schema::table('orders', fn (Blueprint $t) => $t->dropColumn('delivery_load_size'));
        Schema::table('deliveries', fn (Blueprint $t) => $t->dropColumn('load_size'));
    }
};
