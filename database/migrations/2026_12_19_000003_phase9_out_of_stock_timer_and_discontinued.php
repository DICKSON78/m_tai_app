<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            if (! Schema::hasColumn('products', 'out_of_stock_since')) {
                $table->timestamp('out_of_stock_since')->nullable()->index();
            }
            if (! Schema::hasColumn('products', 'is_discontinued')) {
                $table->boolean('is_discontinued')->default(false)->index();
            }
        });

        // Start the timer for products that are already at zero.
        DB::table('products')->where('quantity', '<=', 0)->whereNull('out_of_stock_since')
            ->update(['out_of_stock_since' => DB::raw('updated_at')]);
    }

    public function down(): void
    {
        Schema::table('products', function (Blueprint $table) {
            foreach (['out_of_stock_since', 'is_discontinued'] as $col) {
                if (Schema::hasColumn('products', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
