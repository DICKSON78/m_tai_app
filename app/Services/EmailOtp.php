<?php

namespace App\Services;

use App\Mail\OtpCodeMail;
use App\Models\OtpCode;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\ValidationException;

/**
 * Six-digit codes sent by email: confirm a new account's email, 2-step login on a
 * new device, and password reset. Codes are stored hashed, expire, allow a few
 * attempts and can be resent after a short cooldown.
 */
class EmailOtp
{
    public const TTL_MINUTES = 10;
    public const MAX_ATTEMPTS = 5;
    public const MAX_SENDS = 5;
    public const RESEND_SECONDS = 60;

    /** OTP only runs when the server can actually send email (otherwise nobody could sign in). */
    public static function enabled(): bool
    {
        $flag = config('otp.enabled');
        if ($flag !== null && $flag !== '') {
            return filter_var($flag, FILTER_VALIDATE_BOOLEAN);
        }

        return ! in_array(config('mail.default'), ['log', 'array', null], true);
    }

    /** Employees' accounts are made by their owner (email may not be theirs), so they are not asked. */
    public static function appliesTo(User $user): bool
    {
        return self::enabled() && filled($user->email) && $user->role !== 'employee';
    }

    public static function deviceHash(?string $deviceId): ?string
    {
        $deviceId = trim((string) $deviceId);

        return $deviceId === '' ? null : hash('sha256', $deviceId);
    }

    public static function isTrusted(User $user, ?string $deviceHash): bool
    {
        if (! $deviceHash) {
            return false;
        }

        return DB::table('trusted_devices')->where('user_id', $user->id)->where('device_hash', $deviceHash)->exists();
    }

    public static function trust(User $user, ?string $deviceHash, ?string $deviceName = null): void
    {
        if (! $deviceHash) {
            return;
        }

        DB::table('trusted_devices')->updateOrInsert(
            ['user_id' => $user->id, 'device_hash' => $deviceHash],
            ['device_name' => $deviceName ? mb_substr($deviceName, 0, 120) : null, 'last_used_at' => now(), 'updated_at' => now(), 'created_at' => now()],
        );
    }

    /** Create a fresh code (older open ones of the same purpose stop working) and email it. */
    public static function issue(User $user, string $purpose, array $context = []): OtpCode
    {
        OtpCode::where('user_id', $user->id)->where('purpose', $purpose)->whereNull('consumed_at')
            ->update(['consumed_at' => now()]);

        $code = self::newCode();
        $otp = OtpCode::create([
            'user_id' => $user->id,
            'purpose' => $purpose,
            'code_hash' => Hash::make($code),
            'expires_at' => now()->addMinutes(self::TTL_MINUTES),
            'last_sent_at' => now(),
            'device_hash' => $context['device_hash'] ?? null,
            'guest_device' => (bool) ($context['guest_device'] ?? false),
            'device_name' => isset($context['device_name']) ? mb_substr((string) $context['device_name'], 0, 120) : null,
        ]);

        self::send($user, $purpose, $code);

        return $otp;
    }

    public static function resend(OtpCode $otp): void
    {
        if ($otp->consumed_at || $otp->expires_at->isPast()) {
            throw ValidationException::withMessages(['code' => [__('This code has expired. Please start again.')]]);
        }
        if ($otp->sends >= self::MAX_SENDS) {
            throw ValidationException::withMessages(['code' => [__('Too many codes were sent. Please start again later.')]]);
        }
        if ($otp->last_sent_at && $otp->last_sent_at->diffInSeconds(now()) < self::RESEND_SECONDS) {
            throw ValidationException::withMessages(['code' => [__('Please wait a minute before asking for another code.')]]);
        }

        $code = self::newCode();
        $otp->forceFill([
            'code_hash' => Hash::make($code),
            'attempts' => 0,
            'sends' => $otp->sends + 1,
            'last_sent_at' => now(),
            'expires_at' => now()->addMinutes(self::TTL_MINUTES),
        ])->save();

        self::send($otp->user, $otp->purpose, $code);
    }

    /** Check a code; on success the code is used up. Throws a validation error otherwise. */
    public static function verify(OtpCode $otp, string $code): void
    {
        if ($otp->consumed_at || $otp->expires_at->isPast()) {
            throw ValidationException::withMessages(['code' => [__('This code has expired. Ask for a new one.')]]);
        }
        if ($otp->attempts >= self::MAX_ATTEMPTS) {
            throw ValidationException::withMessages(['code' => [__('Too many wrong codes. Ask for a new one.')]]);
        }

        if (! Hash::check(preg_replace('/\D/', '', $code), $otp->code_hash)) {
            $otp->increment('attempts');
            throw ValidationException::withMessages(['code' => [__('That code is not correct.')]]);
        }

        $otp->forceFill(['consumed_at' => now()])->save();
    }

    /** "j***@gmail.com" so the screen can say where the code went without exposing the address. */
    public static function mask(?string $email): string
    {
        if (! $email || ! str_contains($email, '@')) {
            return '';
        }
        [$local, $domain] = explode('@', $email, 2);

        return mb_substr($local, 0, 1) . str_repeat('*', max(2, min(6, mb_strlen($local) - 1))) . '@' . $domain;
    }

    private static function newCode(): string
    {
        return str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    }

    private static function send(User $user, string $purpose, string $code): void
    {
        try {
            Mail::to($user->email)->send(new OtpCodeMail($code, $purpose, $user->name ?: 'there', self::TTL_MINUTES));
        } catch (\Throwable $e) {
            Log::error('Failed to send OTP email: ' . $e->getMessage());
            throw ValidationException::withMessages(['code' => [__('We could not send the code by email. Please try again shortly.')]]);
        }
    }
}
