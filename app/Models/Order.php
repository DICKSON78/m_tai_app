<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Order extends Model
{
    use HasFactory;

    protected $fillable = [
        'business_id', 'customer_id', 'transaction_code', 'subtotal',
        'discount', 'tax', 'total', 'status', 'payment_status', 'stock_status',
        'notes', 'delivery_address', 'processed_by', 'currency_id', 'currency_code', 'exchange_rate',
        'claimed_by', 'claimed_at', 'packaging_stage', 'stage_completed_at',
        'delivery_requested', 'delivery_vehicle_type', 'delivery_load_size', 'delivery_latitude', 'delivery_longitude', 'delivery_fee', 'delivery_distance_km',
    ];

    protected function casts(): array
    {
        return [
            'subtotal' => 'decimal:2',
            'discount' => 'decimal:2',
            'tax' => 'decimal:2',
            'total' => 'decimal:2',
            'claimed_at' => 'datetime',
            'stage_completed_at' => 'datetime',
            'delivery_requested' => 'boolean',
            'delivery_latitude' => 'float',
            'delivery_longitude' => 'float',
            'delivery_fee' => 'float',
            'delivery_distance_km' => 'float',
        ];
    }

    public function deliveries()
    {
        return $this->hasMany(Delivery::class);
    }

    public function business()
    {
        return $this->belongsTo(Business::class);
    }

    public function currency()
    {
        return $this->belongsTo(Currency::class);
    }

    /** Du4Me: the shop assistant who prepared this order for the customer (Req §5 step 11). */
    public function placedBy()
    {
        return $this->belongsTo(User::class, 'placed_by');
    }

    public function assistedSession()
    {
        return $this->belongsTo(AssistedSession::class);
    }

    public function customer()
    {
        return $this->belongsTo(Customer::class);
    }

    public function items()
    {
        return $this->hasMany(OrderItem::class);
    }

    public function payments()
    {
        return $this->hasMany(Payment::class);
    }

    public function claimer()
    {
        return $this->belongsTo(User::class, 'claimed_by');
    }

    public function processor()
    {
        return $this->belongsTo(User::class, 'processed_by');
    }

    public function delivery()
    {
        return $this->hasOne(Delivery::class);
    }

    public static function generateTransactionCode(): string
    {
        $year = date('Y');
        $prefix = 'TXN-' . $year;

        $last = static::where('transaction_code', 'like', $prefix . '%')
            ->latest('id')
            ->first();

        $number = $last ? intval(substr($last->transaction_code, -5)) + 1 : 1;

        return $prefix . str_pad($number, 5, '0', STR_PAD_LEFT);
    }
}
