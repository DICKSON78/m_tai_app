<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Req §3–4: Guest Device sessions (shared/borrowed device) and remote revocation.
        Schema::table('personal_access_tokens', function (Blueprint $table) {
            if (! Schema::hasColumn('personal_access_tokens', 'is_guest_device')) {
                $table->boolean('is_guest_device')->default(false);
                $table->string('device_label', 120)->nullable();
                $table->string('ip_address', 45)->nullable();
                $table->timestamp('last_activity_at')->nullable();
            }
        });
    }

    public function down(): void
    {
        Schema::table('personal_access_tokens', function (Blueprint $table) {
            if (Schema::hasColumn('personal_access_tokens', 'is_guest_device')) {
                $table->dropColumn(['is_guest_device', 'device_label', 'ip_address', 'last_activity_at']);
            }
        });
    }
};
