<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class Product extends Model
{
    use HasFactory, SoftDeletes;

    protected $appends = ['price', 'compare_at_price'];

    protected $fillable = [
        'business_id', 'category_id', 'name', 'slug', 'sku', 'barcode', 'description',
        'image', 'video', 'buying_price', 'selling_price', 'wholesale_price',
        'retail_price', 'quantity', 'unit', 'low_stock_threshold', 'reorder_quantity',
        'is_track_stock', 'location', 'is_published', 'is_draft',
        'is_discontinued',
    ];

    /** Create Order §8: zero-stock items stay listed for 29 days, then hide (never delete). */
    public const OUT_OF_STOCK_HIDE_DAYS = 30;

    protected static function booted(): void
    {
        static::creating(function (Product $p) {
            if ((int) $p->quantity <= 0 && ! $p->out_of_stock_since) {
                $p->out_of_stock_since = now();
            }
        });

        // Runs after save()/increment()/decrement(); keeps the timer in step with stock.
        static::updated(function (Product $p) {
            if (! $p->wasChanged('quantity')) {
                return;
            }
            $qty = (int) $p->quantity;
            $since = $p->out_of_stock_since;
            if ($qty <= 0 && ! $since) {
                $p->forceFill(['out_of_stock_since' => now()])->saveQuietly();
                AuditLog::log('product_out_of_stock', $p, ['quantity' => $p->getOriginal('quantity')], ['quantity' => $qty], 'Out-of-stock timer started');
            } elseif ($qty > 0 && $since) {
                $p->forceFill(['out_of_stock_since' => null])->saveQuietly();
                AuditLog::log('product_restocked', $p, ['out_of_stock_since' => (string) $since], ['quantity' => $qty], 'Replenished; listing restored');
            }
        });
    }

    /** Hidden from customer autocomplete and new orders after 30 days at zero stock, or when discontinued. */
    public function isHiddenFromCustomers(): bool
    {
        if ($this->is_discontinued) {
            return true;
        }

        return (int) $this->quantity <= 0
            && $this->out_of_stock_since
            && $this->out_of_stock_since->lte(now()->subDays(self::OUT_OF_STOCK_HIDE_DAYS));
    }

    /** Orderable through Create Order: published, not draft, not discontinued, not 30+ days out of stock. */
    public function isOrderable(): bool
    {
        return $this->is_published && ! $this->is_draft && ! $this->isHiddenFromCustomers();
    }

    public function scopeVisibleToCustomers($query)
    {
        $cutoff = now()->subDays(self::OUT_OF_STOCK_HIDE_DAYS);

        return $query->where('is_discontinued', false)
            ->where(function ($q) use ($cutoff) {
                $q->where('quantity', '>', 0)
                    ->orWhereNull('out_of_stock_since')
                    ->orWhere('out_of_stock_since', '>', $cutoff);
            });
    }

    protected function casts(): array
    {
        return [
            'buying_price' => 'decimal:2',
            'selling_price' => 'decimal:2',
            'wholesale_price' => 'decimal:2',
            'retail_price' => 'decimal:2',
            'quantity' => 'integer',
            'low_stock_threshold' => 'integer',
            'reorder_quantity' => 'integer',
            'is_track_stock' => 'boolean',
            'is_published' => 'boolean',
            'is_draft' => 'boolean',
            'is_discontinued' => 'boolean',
            'out_of_stock_since' => 'datetime',
        ];
    }

    public function business()
    {
        return $this->belongsTo(Business::class);
    }

    public function category()
    {
        return $this->belongsTo(Category::class);
    }

    public function orderItems()
    {
        return $this->hasMany(OrderItem::class);
    }

    public function stockMovements()
    {
        return $this->hasMany(StockMovement::class);
    }

    public function stockBatches()
    {
        return $this->hasMany(StockBatch::class);
    }

    /** Create Order §2: merchant-registered selling units (may be empty → the product's own unit/price). */
    public function units()
    {
        return $this->hasMany(ProductUnit::class)->orderByDesc('is_default')->orderBy('position')->orderBy('id');
    }

    /**
     * Units offered to buyers. Without registered units the product's own
     * unit and selling price act as the single unit (two-column Create Order).
     *
     * @return array<int, array{id: ?int, unit_label: string, price: float, pack_size: ?int, is_default: bool}>
     */
    public function sellingUnits(): array
    {
        $units = $this->relationLoaded('units') ? $this->units : $this->units()->get();
        if ($units->isEmpty()) {
            return [[
                'id' => null,
                'unit_label' => $this->unit ?: 'Piece',
                'price' => (float) $this->selling_price,
                'pack_size' => null,
                'is_default' => true,
            ]];
        }

        return $units->map(fn (ProductUnit $u) => [
            'id' => $u->id,
            'unit_label' => $u->unit_label,
            'price' => (float) $u->price,
            'pack_size' => $u->pack_size,
            'is_default' => (bool) $u->is_default,
        ])->values()->all();
    }

    public function getStockLevelAttribute()
    {
        if ($this->quantity <= 0) {
            return 'out_of_stock';
        }
        $threshold = max(1, (int) $this->low_stock_threshold);
        if ($this->quantity <= $threshold) {
            return 'low';
        }
        if ($this->quantity <= $threshold * 3) {
            return 'medium';
        }

        return 'healthy';
    }

    public function getPriceAttribute()
    {
        if ($this->selling_price > 0) {
            return (float) $this->selling_price;
        }
        if ((float) $this->retail_price > 0) {
            return (float) $this->retail_price;
        }

        return (float) $this->selling_price;
    }

    public function getCompareAtPriceAttribute()
    {
        $price = $this->price;
        $wholesale = (float) $this->wholesale_price;

        return $wholesale > $price ? $wholesale : null;
    }

    public function getStockValueCostAttribute()
    {
        return $this->quantity * (float) $this->buying_price;
    }

    public function getStockValueRetailAttribute()
    {
        return $this->quantity * (float) $this->selling_price;
    }

    public function reviews()
    {
        return $this->hasMany(Review::class);
    }

    public function images()
    {
        return $this->hasMany(ProductImage::class)->orderBy('sort_order');
    }

    public function primaryImage()
    {
        return $this->hasOne(ProductImage::class)->where('is_primary', true);
    }

    public function variants()
    {
        return $this->hasMany(ProductVariant::class);
    }

    public function averageRating()
    {
        return $this->reviews()->where('is_approved', true)->avg('rating');
    }

    public function reviewsCount()
    {
        return $this->reviews()->where('is_approved', true)->count();
    }
}
