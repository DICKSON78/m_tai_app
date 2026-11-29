<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->string('stock_status')->default('pending')->after('payment_status');
        });

        Schema::table('order_items', function (Blueprint $table) {
            // `quantity` remains the customer's requested quantity.
            $table->integer('confirmed_quantity')->nullable()->after('quantity');
            $table->string('availability_status')->default('pending')->after('confirmed_quantity');
            $table->boolean('stock_deducted')->default(false)->after('availability_status');
            $table->integer('deducted_quantity')->default(0)->after('stock_deducted');
            $table->foreignId('confirmed_by')->nullable()->constrained('users')->nullOnDelete()->after('deducted_quantity');
            $table->timestamp('confirmed_at')->nullable()->after('confirmed_by');
        });

        // Legacy checkouts deducted stock at submission. Preserve that state so
        // cancelling those orders can still restore the right quantity.
        $activeOrderIds = DB::table('orders')->where('status', '!=', 'cancelled')->pluck('id');

        DB::table('orders')->where('status', '!=', 'cancelled')->update(['stock_status' => 'available']);

        if ($activeOrderIds->isNotEmpty()) {
            DB::table('order_items')->whereIn('order_id', $activeOrderIds->all())->update([
                'availability_status' => 'available',
                'confirmed_quantity' => DB::raw('quantity'),
                'stock_deducted' => true,
                'deducted_quantity' => DB::raw('quantity'),
                'confirmed_at' => now(),
            ]);
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('order_items', function (Blueprint $table) {
            $table->dropColumn([
                'confirmed_quantity',
                'availability_status',
                'stock_deducted',
                'deducted_quantity',
                'confirmed_by',
                'confirmed_at',
            ]);
        });

        Schema::table('orders', function (Blueprint $table) {
            $table->dropColumn('stock_status');
        });
    }
};
