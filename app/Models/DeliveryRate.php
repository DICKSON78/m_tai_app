<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Fare for one vehicle type: base fare + price per road kilometre (admin can change). */
class DeliveryRate extends Model
{
    protected $fillable = ['vehicle_type', 'label', 'base_fare', 'per_km', 'is_active', 'sort'];

    protected function casts(): array
    {
        return [
            'base_fare' => 'float',
            'per_km' => 'float',
            'is_active' => 'boolean',
            'sort' => 'integer',
        ];
    }
}
