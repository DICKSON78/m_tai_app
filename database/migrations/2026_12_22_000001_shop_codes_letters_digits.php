<?php

use App\Models\Business;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Shop Codes move from "Ilala-00001" to "TDX209837" (3 letters + 6 digits).
 * The old code is kept in legacy_business_code so links already shared still
 * open the same shop.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('businesses', function (Blueprint $table) {
            $table->string('legacy_business_code')->nullable()->after('business_code')->index();
        });

        DB::table('businesses')->orderBy('id')->select('id', 'business_code')->get()->each(function ($row) {
            if (preg_match('/^[A-Z]{3}\d{6}$/', (string) $row->business_code)) {
                return;
            }
            DB::table('businesses')->where('id', $row->id)->update([
                'legacy_business_code' => $row->business_code,
                'business_code' => Business::generateBusinessCode(),
            ]);
        });
    }

    public function down(): void
    {
        DB::table('businesses')->whereNotNull('legacy_business_code')->get()->each(function ($row) {
            DB::table('businesses')->where('id', $row->id)->update(['business_code' => $row->legacy_business_code]);
        });

        Schema::table('businesses', function (Blueprint $table) {
            $table->dropColumn('legacy_business_code');
        });
    }
};
