<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Crypt;

/**
 * Du4Me assisted purchase (Req §5–6).
 * REQUESTED → AUTHORIZED → ORDER_DRAFT → SUBMITTED → CLOSED; EXPIRED / REVOKED.
 */
class AssistedSession extends Model
{
    public const REQUESTED = 'REQUESTED';
    public const AUTHORIZED = 'AUTHORIZED';
    public const ORDER_DRAFT = 'ORDER_DRAFT';
    public const SUBMITTED = 'SUBMITTED';
    public const CLOSED = 'CLOSED';
    public const EXPIRED = 'EXPIRED';
    public const REVOKED = 'REVOKED';

    public const OTP_MINUTES = 10;
    public const OTP_MAX_ATTEMPTS = 5;
    public const WORKSPACE_MINUTES = 60;   // assistant time to prepare the order once authorised
    public const CONFIRM_HOURS = 24;       // customer time to confirm a submitted order

    public const OPEN = [self::REQUESTED, self::AUTHORIZED, self::ORDER_DRAFT, self::SUBMITTED];

    protected $fillable = [
        'business_id', 'assistant_user_id', 'target_user_id', 'target_business_id', 'status',
        'otp_encrypted', 'otp_expires_at', 'otp_attempts', 'authorized_at', 'authorized_via', 'expires_at',
        'draft_items', 'draft_notes', 'delivery_address', 'payment_method', 'draft_total', 'customer_note',
        'submitted_at', 'order_id', 'closed_at', 'close_reason',
    ];

    protected $hidden = ['otp_encrypted'];

    protected function casts(): array
    {
        return [
            'otp_expires_at' => 'datetime',
            'authorized_at' => 'datetime',
            'expires_at' => 'datetime',
            'submitted_at' => 'datetime',
            'closed_at' => 'datetime',
            'draft_items' => 'array',
            'draft_total' => 'decimal:2',
        ];
    }

    public function business()
    {
        return $this->belongsTo(Business::class);
    }

    public function assistant()
    {
        return $this->belongsTo(User::class, 'assistant_user_id');
    }

    public function target()
    {
        return $this->belongsTo(User::class, 'target_user_id');
    }

    public function targetBusiness()
    {
        return $this->belongsTo(Business::class, 'target_business_id');
    }

    public function order()
    {
        return $this->belongsTo(Order::class);
    }

    public function isOpen(): bool
    {
        return in_array($this->status, self::OPEN, true);
    }

    /** Issues a fresh single-use code; returns it in clear only to the caller. */
    public function issueCode(): string
    {
        $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        $this->forceFill([
            'otp_encrypted' => Crypt::encryptString($code),
            'otp_expires_at' => now()->addMinutes(self::OTP_MINUTES),
            'otp_attempts' => 0,
        ])->save();

        return $code;
    }

    /** The code, readable only while it is still usable (shown to the account holder). */
    public function currentCode(): ?string
    {
        if ($this->status !== self::REQUESTED || ! $this->otp_encrypted || $this->otp_expires_at?->isPast()) {
            return null;
        }

        return Crypt::decryptString($this->otp_encrypted);
    }

    /** Applies time limits lazily; returns true when the session just expired. */
    public function expireIfDue(): bool
    {
        $due = match ($this->status) {
            self::REQUESTED => $this->otp_expires_at?->isPast(),
            self::AUTHORIZED, self::ORDER_DRAFT, self::SUBMITTED => $this->expires_at?->isPast(),
            default => false,
        };

        if (! $due) {
            return false;
        }

        $this->forceFill([
            'status' => self::EXPIRED,
            'otp_encrypted' => null,
            'closed_at' => now(),
            'close_reason' => 'expired',
        ])->save();

        return true;
    }

    /** "J*** M***" — enough to avoid helping the wrong person, nothing more (Req §5 step 2). */
    public static function maskName(?string $name): string
    {
        $parts = preg_split('/\s+/', trim((string) $name)) ?: [];

        return collect($parts)->filter()->map(fn ($p) => mb_substr($p, 0, 1).'***')->implode(' ') ?: '***';
    }
}
