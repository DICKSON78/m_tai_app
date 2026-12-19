<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Create Order §2: a selling unit registered by the merchant (Piece, Carton, ...) with its own price. */
class ProductUnit extends Model
{
    protected $fillable = ['product_id', 'unit_label', 'price', 'pack_size', 'is_default', 'position'];

    protected function casts(): array
    {
        return [
            'price' => 'decimal:2',
            'pack_size' => 'integer',
            'is_default' => 'boolean',
            'position' => 'integer',
        ];
    }

    public function product()
    {
        return $this->belongsTo(Product::class);
    }
}
