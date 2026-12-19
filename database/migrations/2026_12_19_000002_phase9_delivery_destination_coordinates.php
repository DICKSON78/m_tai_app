<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('deliveries', function (Blueprint $table) {
            if (! Schema::hasColumn('deliveries', 'destination_latitude')) {
                $table->decimal('destination_latitude', 10, 7)->nullable()->after('pickup_longitude');
                $table->decimal('destination_longitude', 10, 7)->nullable()->after('destination_latitude');
            }
        });
    }

    public function down(): void
    {
        Schema::table('deliveries', function (Blueprint $table) {
            if (Schema::hasColumn('deliveries', 'destination_latitude')) {
                $table->dropColumn(['destination_latitude', 'destination_longitude']);
            }
        });
    }
};
