<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Casts\Attribute;

class Business extends Model
{
    use HasFactory;

    protected $appends = ['logo', 'logo_url', 'name'];

    protected $fillable = [
        'user_id', 'business_name', 'business_logo', 'business_code',
        'business_type', 'business_category', 'region', 'district',
        'ward', 'street', 'road', 'working_days', 'working_hours',
        'payment_code', 'bank_account_number', 'opening_capital',
        'status', 'is_published', 'settings', 'suspension_reason', 'verified_at',
        'latitude', 'longitude',
    ];

    protected function casts(): array
    {
        return [
            'latitude' => 'float',
            'longitude' => 'float',
            'working_days' => 'array',
            'working_hours' => 'array',
            'opening_capital' => 'decimal:2',
            'is_published' => 'boolean',
            'settings' => 'array',
        ];
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function capitals()
    {
        return $this->hasMany(BusinessCapital::class);
    }

    public function products()
    {
        return $this->hasMany(Product::class);
    }

    public function categories()
    {
        return $this->hasMany(Category::class);
    }

    public function orders()
    {
        return $this->hasMany(Order::class);
    }

    public function expenses()
    {
        return $this->hasMany(Expense::class);
    }

    public function loans()
    {
        return $this->hasMany(Loan::class);
    }

    public function employees()
    {
        return $this->hasMany(Employee::class);
    }

    public function customers()
    {
        return $this->hasMany(Customer::class);
    }

    public function deliveries()
    {
        return $this->hasMany(Delivery::class);
    }

    public function importGoods()
    {
        return $this->hasMany(ImportGood::class);
    }

    public function investments()
    {
        return $this->hasMany(Investment::class);
    }

    public function businessProjects()
    {
        return $this->hasMany(BusinessProject::class);
    }

    public function subscriptions()
    {
        return $this->hasMany(Subscription::class);
    }

    public function stockMovements()
    {
        return $this->hasMany(StockMovement::class);
    }

    public function stockBatches()
    {
        return $this->hasMany(StockBatch::class);
    }

    public function stockCounts()
    {
        return $this->hasMany(StockCount::class);
    }

    public function payments()
    {
        return $this->hasMany(Payment::class);
    }

    public function creditSales()
    {
        return $this->hasMany(CreditSale::class);
    }

    public function coupons()
    {
        return $this->hasMany(Coupon::class);
    }

    /** Letters for Shop Codes: no I or O, so a code is never misread as 1 or 0. */
    private const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

    /**
     * Shop Code: 3 letters + 6 digits, e.g. TDX209837. Unique across current
     * and legacy codes. $district is kept for old callers and is ignored.
     */
    public static function generateBusinessCode($district = null): string
    {
        do {
            $letters = '';
            for ($i = 0; $i < 3; $i++) {
                $letters .= self::CODE_LETTERS[random_int(0, strlen(self::CODE_LETTERS) - 1)];
            }
            $code = $letters.str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        } while (static::where('business_code', $code)->orWhere('legacy_business_code', $code)->exists());

        return $code;
    }

    /** Find a shop by its Shop Code, or by its old district code so earlier links keep working. */
    /** Name and contact lines for the header of a PDF issued in this business's name. */
    public function pdfBrand(): array
    {
        $this->loadMissing('user');

        return [
            'name' => $this->name,
            'code' => $this->business_code,
            'address' => collect([$this->street, $this->ward, $this->district, $this->region])
                ->filter(fn ($p) => filled($p))->unique()->join(', '),
            'phone' => $this->user->phone ?? '',
            'email' => $this->user->email ?? '',
        ];
    }

    public static function findByCode(?string $code): ?self
    {
        $code = strtoupper(trim((string) $code));
        if ($code === '') {
            return null;
        }

        return static::whereRaw('UPPER(business_code) = ?', [$code])->first()
            ?? static::whereRaw('UPPER(legacy_business_code) = ?', [$code])->first();
    }

    protected function logo(): Attribute
    {
        return Attribute::make(
            get: fn () => $this->business_logo,
        );
    }

    protected function name(): Attribute
    {
        return Attribute::make(
            get: fn () => $this->business_name,
        );
    }

    protected function logoUrl(): Attribute
    {
        return Attribute::make(
            get: fn () => $this->business_logo
                ? (str_starts_with($this->business_logo, 'http')
                    ? $this->business_logo
                    : url('storage/'.$this->business_logo))
                : null,
        );
    }
}
