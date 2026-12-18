<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Phase 8 transport workflow (Transport spec §3–8, D-10/D-11/D-12):
 * - delivery status becomes a string so a first leg can be `transferred`
 * - delivery legs (parent/incident/leg_number) and initial loading cost verification
 * - richer incident fields, append-only incident updates and evidence files
 * - append-only fee events (reported/assessed/approved/rejected/deduction/adjustment/disputed)
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('deliveries', function (Blueprint $table) {
            $table->string('status', 30)->default('pending')->change();
            // Completion codes are stored encrypted (receiver-only, Transport spec §7).
            $table->text('completion_code')->nullable()->change();
        });

        foreach (DB::table('deliveries')->whereNotNull('completion_code')->get(['id', 'completion_code']) as $row) {
            DB::table('deliveries')->where('id', $row->id)->update([
                'completion_code' => Crypt::encryptString((string) $row->completion_code),
            ]);
        }

        Schema::table('deliveries', function (Blueprint $table) {
            $table->foreignId('parent_delivery_id')->nullable()->after('order_id')->constrained('deliveries')->nullOnDelete();
            $table->unsignedBigInteger('incident_id')->nullable()->after('parent_delivery_id');
            $table->unsignedSmallInteger('leg_number')->default(1)->after('incident_id');
            $table->timestamp('transferred_at')->nullable()->after('accepted_at');
            $table->decimal('loading_cost', 15, 2)->nullable()->after('offered_price');
            $table->foreignId('loading_cost_verified_by')->nullable()->after('loading_cost')->constrained('users')->nullOnDelete();
            $table->timestamp('loading_cost_verified_at')->nullable()->after('loading_cost_verified_by');
            $table->boolean('loading_cost_disputed')->default(false)->after('loading_cost_verified_at');
            $table->text('loading_cost_dispute_reason')->nullable()->after('loading_cost_disputed');
            $table->index('parent_delivery_id');
        });

        Schema::table('delivery_incidents', function (Blueprint $table) {
            $table->string('reference_no', 20)->nullable()->unique()->after('id');
            $table->string('cargo_status', 20)->default('unknown')->after('cargo_condition_percent');
            $table->string('vehicle_identifier', 50)->nullable()->after('cargo_status');
            $table->decimal('latitude', 10, 7)->nullable()->after('location');
            $table->decimal('longitude', 10, 7)->nullable()->after('latitude');
            $table->string('responsible_party', 30)->nullable()->after('reviewed_at');
            $table->text('responsibility_reason')->nullable()->after('responsible_party');
        });

        DB::table('delivery_incidents')->where('status', 'reported')->update(['status' => 'submitted']);
        DB::table('delivery_incidents')->where('status', 'reviewing')->update(['status' => 'under_review']);
        foreach (DB::table('delivery_incidents')->whereNull('reference_no')->pluck('id') as $id) {
            DB::table('delivery_incidents')->where('id', $id)->update([
                'reference_no' => 'INC-'.str_pad((string) $id, 6, '0', STR_PAD_LEFT),
            ]);
        }

        Schema::create('delivery_incident_updates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('incident_id')->constrained('delivery_incidents')->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('action', 40);
            $table->json('old_values')->nullable();
            $table->json('new_values')->nullable();
            $table->text('note')->nullable();
            $table->timestamp('created_at')->nullable();

            $table->index(['incident_id', 'created_at']);
        });

        Schema::create('delivery_incident_evidence', function (Blueprint $table) {
            $table->id();
            $table->foreignId('incident_id')->constrained('delivery_incidents')->cascadeOnDelete();
            $table->foreignId('uploaded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('path');
            $table->string('original_name')->nullable();
            $table->string('mime_type', 100)->nullable();
            $table->timestamp('uploaded_at')->nullable();
        });

        Schema::create('delivery_fee_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('delivery_id')->constrained('deliveries')->cascadeOnDelete();
            $table->foreignId('incident_id')->nullable()->constrained('delivery_incidents')->nullOnDelete();
            $table->string('type', 40);
            $table->decimal('amount', 15, 2)->nullable();
            $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('responsible_party', 30)->nullable();
            $table->text('reason')->nullable();
            $table->json('meta')->nullable();
            $table->timestamp('created_at')->nullable();

            $table->index(['delivery_id', 'type']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('delivery_fee_events');
        Schema::dropIfExists('delivery_incident_evidence');
        Schema::dropIfExists('delivery_incident_updates');

        Schema::table('delivery_incidents', function (Blueprint $table) {
            $table->dropUnique(['reference_no']);
            $table->dropColumn([
                'reference_no', 'cargo_status', 'vehicle_identifier', 'latitude', 'longitude',
                'responsible_party', 'responsibility_reason',
            ]);
        });

        Schema::table('deliveries', function (Blueprint $table) {
            $table->dropIndex(['parent_delivery_id']);
            $table->dropConstrainedForeignId('parent_delivery_id');
            $table->dropConstrainedForeignId('loading_cost_verified_by');
            $table->dropColumn([
                'incident_id', 'leg_number', 'transferred_at', 'loading_cost',
                'loading_cost_verified_at', 'loading_cost_disputed', 'loading_cost_dispute_reason',
            ]);
        });
    }
};
