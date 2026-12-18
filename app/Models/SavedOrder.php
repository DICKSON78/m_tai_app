<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Create Order §7: a reusable template for one customer in one store. */
class SavedOrder extends Model
{
    protected $fillable = ['user_id', 'business_id', 'name'];

    public function items()
    {
        return $this->hasMany(SavedOrderItem::class)->orderBy('position')->orderBy('id');
    }

    public function business()
    {
        return $this->belongsTo(Business::class);
    }
}
