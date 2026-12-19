<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class OrderItem extends Model
{
    use HasFactory;

    protected $fillable = [
        'order_id', 'product_id', 'product_unit_id', 'unit_label', 'pack_size', 'quantity', 'unit_price', 'total_price',
        'confirmed_quantity', 'availability_status', 'stock_deducted',
        'deducted_quantity', 'confirmed_by', 'confirmed_at',
    ];

    protected function casts(): array
    {
        return [
            'unit_price' => 'decimal:2',
            'total_price' => 'decimal:2',
            'confirmed_quantity' => 'integer',
            'stock_deducted' => 'boolean',
            'deducted_quantity' => 'integer',
            'confirmed_at' => 'datetime',
        ];
    }

    public function order()
    {
        return $this->belongsTo(Order::class);
    }

    public function product()
    {
        return $this->belongsTo(Product::class);
    }

    public function confirmer()
    {
        return $this->belongsTo(User::class, 'confirmed_by');
    }
}
