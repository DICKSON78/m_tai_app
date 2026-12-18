<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;

/**
 * Portable date-bucket SQL. Production runs MySQL (DATE_FORMAT); local
 * development and the test-suite run SQLite (strftime).
 */
final class SqlDate
{
    /** @param  string  $format  MySQL DATE_FORMAT tokens: %Y %m %d %u */
    public static function format(string $column, string $format): string
    {
        return match (DB::connection()->getDriverName()) {
            'sqlite' => "strftime('".str_replace('%u', '%W', $format)."', {$column})",
            'pgsql' => "to_char({$column}, '".strtr($format, ['%Y' => 'YYYY', '%m' => 'MM', '%d' => 'DD', '%u' => 'IW'])."')",
            default => "DATE_FORMAT({$column}, '{$format}')",
        };
    }
}
