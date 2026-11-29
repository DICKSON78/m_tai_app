<?php

namespace App\Support;

class Phone
{
    /**
     * Return a stable authentication form for a phone number.
     *
     * Tanzania numbers are kept as the familiar 10-digit local form so existing
     * accounts continue to work. Other international numbers retain their
     * leading "+". Formatting separators are removed.
     */
    public static function normalize(?string $phone): ?string
    {
        if ($phone === null) {
            return null;
        }

        $compact = preg_replace('/[\s\-().]/', '', trim($phone));

        if (! is_string($compact) || $compact === '') {
            return null;
        }

        $hasPlus = str_starts_with($compact, '+');
        $digits = preg_replace('/[^0-9]/', '', $compact);

        if (! is_string($digits) || $digits === '') {
            return null;
        }

        if (str_starts_with($digits, '255') && strlen($digits) === 12) {
            return '0'.substr($digits, 3);
        }

        return $hasPlus ? '+'.ltrim($digits, '0') : $digits;
    }

    public static function isPhone(?string $phone): bool
    {
        $normalized = static::normalize($phone);

        return $normalized !== null && preg_match('/^\+?[0-9]{10,15}$/', $normalized) === 1;
    }
}
