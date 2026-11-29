<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('checkout_requests', function (Blueprint $table) {
            $table->id();
            $table->string('idempotency_key', 255)->unique();
            $table->string('fingerprint', 64);
            $table->foreignId('user_id')->nullable();
            $table->string('status', 20)->default('pending');
            $table->boolean('used_explicit_key')->default(false);
            $table->integer('response_status')->nullable();
            $table->json('response_body')->nullable();
            $table->timestamps();

            $table->index('status');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('checkout_requests');
    }
};
