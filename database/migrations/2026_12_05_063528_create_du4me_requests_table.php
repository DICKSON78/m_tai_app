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
        Schema::create('du4me_requests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete(); // requester
            $table->foreignId('business_id')->nullable()->constrained()->nullOnDelete(); // optional target shop
            $table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete(); // staff/owner handling
            $table->string('title');
            $table->text('description')->nullable();
            $table->string('attachment_path')->nullable(); // D-14: attachment-only, no auto-import
            $table->string('status', 30)->default('requested'); // requested,purchased,ready,delivered,confirmed,cancelled
            $table->string('recorded_reference')->nullable(); // D-15: recorded reference/OTP, no silent commit
            $table->timestamp('receiver_confirmed_at')->nullable(); // D-13: closes on receiver confirmation
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'status']);
            $table->index(['business_id', 'status']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('du4me_requests');
    }
};
