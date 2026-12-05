<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('deliveries', function (Blueprint $table) {
            $table->string('completion_code', 12)->nullable()->after('auto_dispatched');
            $table->timestamp('completion_code_expires_at')->nullable()->after('completion_code');
            $table->timestamp('completion_code_used_at')->nullable()->after('completion_code_expires_at');
            $table->foreignId('completion_confirmed_by')->nullable()->after('completion_code_used_at')->constrained('users')->nullOnDelete();
        });

        Schema::create('delivery_incidents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('delivery_id')->constrained('deliveries')->cascadeOnDelete();
            $table->foreignId('reported_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('reporter_role', 30)->nullable();
            $table->string('incident_type', 50);
            $table->string('status', 30)->default('reported'); // reported/reviewing/resolved/disputed
            $table->unsignedTinyInteger('vehicle_condition_percent')->nullable(); // 25/50/75/100
            $table->unsignedTinyInteger('cargo_condition_percent')->nullable(); // 25/50/75/100
            $table->text('description')->nullable();
            $table->string('location')->nullable();
            $table->string('police_reference')->nullable();
            $table->string('insurer_reference')->nullable();
            $table->json('evidence_photos')->nullable();
            $table->text('resolution_notes')->nullable();
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->timestamps();

            $table->index(['delivery_id', 'status']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('delivery_incidents');
        Schema::table('deliveries', function (Blueprint $table) {
            $table->dropConstrainedForeignId('completion_confirmed_by');
            $table->dropColumn([
                'completion_code',
                'completion_code_expires_at',
                'completion_code_used_at',
            ]);
        });
    }
};
