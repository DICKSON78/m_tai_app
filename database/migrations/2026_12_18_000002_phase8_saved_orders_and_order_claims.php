<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Create Order §7: reusable order templates scoped by customer + store.
 * Requirements §8: staff claim an incoming order and record packaging stages.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('saved_orders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('business_id')->constrained()->cascadeOnDelete();
            $table->string('name', 120);
            $table->timestamps();

            $table->index(['user_id', 'business_id']);
        });

        Schema::create('saved_order_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('saved_order_id')->constrained('saved_orders')->cascadeOnDelete();
            // Kept even when the product is later hidden; never cascade-deleted.
            $table->unsignedBigInteger('product_id');
            $table->unsignedBigInteger('product_variant_id')->nullable();
            $table->unsignedInteger('quantity');
            $table->string('unit_label', 40)->nullable();
            $table->unsignedInteger('position')->default(0);
            $table->timestamps();

            $table->index('product_id');
        });

        Schema::table('orders', function (Blueprint $table) {
            $table->foreignId('claimed_by')->nullable()->after('processed_by')->constrained('users')->nullOnDelete();
            $table->timestamp('claimed_at')->nullable()->after('claimed_by');
            $table->string('packaging_stage', 20)->nullable()->after('claimed_at');
            $table->timestamp('stage_completed_at')->nullable()->after('packaging_stage');
        });
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropConstrainedForeignId('claimed_by');
            $table->dropColumn(['claimed_at', 'packaging_stage', 'stage_completed_at']);
        });
        Schema::dropIfExists('saved_order_items');
        Schema::dropIfExists('saved_orders');
    }
};
