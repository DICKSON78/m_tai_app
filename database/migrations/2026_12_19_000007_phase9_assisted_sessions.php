<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Requirements §5–6 (Du4Me / Do for Me): a shop assistant prepares a NEW order
 * for another customer only after that customer authorises this one task.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('assisted_sessions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_id')->constrained()->cascadeOnDelete(); // selling shop
            $table->foreignId('assistant_user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('target_user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('target_business_id')->nullable()->constrained('businesses')->nullOnDelete();
            $table->string('status', 20)->default('REQUESTED');
            $table->text('otp_encrypted')->nullable();
            $table->timestamp('otp_expires_at')->nullable();
            $table->unsignedTinyInteger('otp_attempts')->default(0);
            $table->timestamp('authorized_at')->nullable();
            $table->string('authorized_via', 10)->nullable(); // in_app | code
            $table->timestamp('expires_at')->nullable();
            $table->json('draft_items')->nullable();
            $table->text('draft_notes')->nullable();
            $table->string('delivery_address', 500)->nullable();
            $table->string('payment_method', 20)->nullable();
            $table->decimal('draft_total', 15, 2)->nullable();
            $table->text('customer_note')->nullable();
            $table->timestamp('submitted_at')->nullable();
            $table->foreignId('order_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamp('closed_at')->nullable();
            $table->string('close_reason', 30)->nullable();
            $table->timestamps();

            $table->index(['target_user_id', 'status']);
            $table->index(['assistant_user_id', 'status']);
        });

        Schema::table('orders', function (Blueprint $table) {
            $table->foreignId('placed_by')->nullable()->after('customer_id')->constrained('users')->nullOnDelete();
            $table->foreignId('assisted_session_id')->nullable()->after('placed_by')->constrained('assisted_sessions')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropConstrainedForeignId('assisted_session_id');
            $table->dropConstrainedForeignId('placed_by');
        });
        Schema::dropIfExists('assisted_sessions');
    }
};
