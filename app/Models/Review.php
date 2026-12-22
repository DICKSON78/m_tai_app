<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Review extends Model
{
    use HasFactory;

    protected $fillable = [
        'product_id', 'user_id', 'order_id', 'rating', 'comment', 'tags', 'is_approved',
    ];

    protected $casts = [
        'rating' => 'integer',
        'is_approved' => 'boolean',
        'tags' => 'array',
    ];

    /** Feedback a customer can pick (no typing). Keys are stored; apps show the labels. */
    public const FEEDBACK_TAGS = [
        'good_quality', 'value_for_money', 'as_described', 'fresh', 'well_packed', 'good_service',
        'poor_quality', 'overpriced', 'not_as_described', 'expired', 'damaged', 'poor_service',
    ];

    public function product()
    {
        return $this->belongsTo(Product::class);
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function order()
    {
        return $this->belongsTo(Order::class);
    }
}
