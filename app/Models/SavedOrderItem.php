<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SavedOrderItem extends Model
{
    protected $fillable = ['saved_order_id', 'product_id', 'product_variant_id', 'quantity', 'unit_label', 'position'];

    protected function casts(): array
    {
        return ['quantity' => 'integer', 'position' => 'integer'];
    }

    public function product()
    {
        return $this->belongsTo(Product::class)->withTrashed();
    }
}
