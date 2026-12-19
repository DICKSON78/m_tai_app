<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Create Order §2: merchant-registered selling units, each with its own price.
        Schema::create('product_units', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->string('unit_label', 40);
            $table->decimal('price', 12, 2);
            // Optional stock conversion the merchant sets (e.g. Carton = 24 pieces); never inferred.
            $table->unsignedInteger('pack_size')->nullable();
            $table->boolean('is_default')->default(false);
            $table->unsignedInteger('position')->default(0);
            $table->timestamps();
            $table->unique(['product_id', 'unit_label']);
        });

        Schema::table('order_items', function (Blueprint $table) {
            if (! Schema::hasColumn('order_items', 'unit_label')) {
                $table->unsignedBigInteger('product_unit_id')->nullable()->after('product_id');
                $table->string('unit_label', 40)->nullable()->after('product_unit_id');
                $table->unsignedInteger('pack_size')->nullable()->after('unit_label');
            }
        });
    }

    public function down(): void
    {
        Schema::table('order_items', function (Blueprint $table) {
            if (Schema::hasColumn('order_items', 'unit_label')) {
                $table->dropColumn(['product_unit_id', 'unit_label', 'pack_size']);
            }
        });
        Schema::dropIfExists('product_units');
    }
};
