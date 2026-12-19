<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Business;
use App\Models\Product;
use App\Services\SubscriptionLifecycle;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use PhpOffice\PhpSpreadsheet\IOFactory;

/**
 * Create Order §3 — Upload Excel inside ONE store. Rows are matched only
 * against this store's visible catalogue and returned as a preview; nothing
 * is submitted or saved until the buyer confirms in Create Order (D-14).
 */
class OrderImportController extends Controller
{
    private const MAX_ROWS = 500;

    private const HEADERS = [
        'product' => ['product', 'item', 'name', 'product name', 'bidhaa'],
        'size' => ['size', 'variant', 'ukubwa'],
        'unit' => ['unit', 'selling unit', 'kipimo'],
        'qty' => ['qty', 'quantity', 'idadi', 'quantities'],
    ];

    public function template(Business $business)
    {
        $csv = "product,size,unit,qty\nDrinking Water,1 Litre,Carton,2\nRice,,Piece,5\n";

        return response($csv, 200, [
            'Content-Type' => 'text/csv',
            'Content-Disposition' => 'attachment; filename="m-tai-order-template.csv"',
        ]);
    }

    public function preview(Request $request, Business $business)
    {
        $request->validate(['file' => 'required|file|max:2048|mimes:xlsx,xls,csv,txt']);

        if ($business->status !== 'active' || ! $business->is_published || app(SubscriptionLifecycle::class)->isDormant($business)) {
            return response()->json(['message' => __('This shop is not open.')], 422);
        }

        try {
            $rows = $this->readRows($request->file('file')->getRealPath(), strtolower($request->file('file')->getClientOriginalExtension()));
        } catch (\Throwable $e) {
            return response()->json(['message' => __('The file could not be read. Use the template (product, size, unit, qty).')], 422);
        }

        [$map, $start] = $this->headerMap($rows);
        if (! isset($map['product'], $map['qty'])) {
            return response()->json(['message' => __('The file needs at least "product" and "qty" columns.')], 422);
        }

        $catalogue = Product::where('business_id', $business->id)
            ->where('is_published', true)->where('is_draft', false)
            ->visibleToCustomers()
            ->with('units')
            ->get();

        $out = [];
        foreach (array_slice($rows, $start, self::MAX_ROWS, true) as $i => $r) {
            $name = trim((string) ($r[$map['product']] ?? ''));
            $size = isset($map['size']) ? trim((string) ($r[$map['size']] ?? '')) : '';
            $unitIn = isset($map['unit']) ? trim((string) ($r[$map['unit']] ?? '')) : '';
            $qtyRaw = trim((string) ($r[$map['qty']] ?? ''));
            if ($name === '' && $qtyRaw === '') {
                continue;
            }
            $out[] = $this->matchRow($i + 1, $name, $size, $unitIn, $qtyRaw, $catalogue);
        }

        $counts = collect($out)->countBy('status');

        return response()->json([
            'business_id' => $business->id,
            'rows' => $out,
            'summary' => [
                'total' => count($out),
                'matched' => $counts['matched'] ?? 0,
                'not_listed' => $counts['not_listed'] ?? 0,
                'ambiguous' => $counts['ambiguous'] ?? 0,
                'needs_fix' => ($counts['unit_not_registered'] ?? 0) + ($counts['invalid_quantity'] ?? 0),
            ],
            'notice' => __('Preview only. Review the rows, then add them to your order. Items not listed in this store are not submitted.'),
        ]);
    }

    private function readRows(string $path, string $ext): array
    {
        if (in_array($ext, ['csv', 'txt'], true)) {
            $rows = [];
            $fh = fopen($path, 'r');
            while (($line = fgetcsv($fh, 0, ',', '"', '\\')) !== false) {
                $rows[] = $line;
            }
            fclose($fh);

            return $rows;
        }

        $sheet = IOFactory::load($path)->getActiveSheet();

        return $sheet->toArray(null, true, false, false);
    }

    /** @return array{0: array<string,int>, 1: int} */
    private function headerMap(array $rows): array
    {
        foreach (array_slice($rows, 0, 5, true) as $idx => $row) {
            $map = [];
            foreach ($row as $col => $cell) {
                $h = Str::lower(trim((string) $cell));
                foreach (self::HEADERS as $key => $aliases) {
                    if (! isset($map[$key]) && in_array($h, $aliases, true)) {
                        $map[$key] = $col;
                    }
                }
            }
            if (isset($map['product'], $map['qty'])) {
                return [$map, $idx + 1];
            }
        }

        // No header row: assume product, size, unit, qty.
        return [['product' => 0, 'size' => 1, 'unit' => 2, 'qty' => 3], 0];
    }

    private function matchRow(int $line, string $name, string $size, string $unitIn, string $qtyRaw, $catalogue): array
    {
        $base = ['row' => $line, 'input' => ['product' => $name, 'size' => $size, 'unit' => $unitIn, 'qty' => $qtyRaw]];
        $needle = Str::lower(trim($name.' '.$size));
        $plain = Str::lower($name);

        $exact = $catalogue->filter(fn ($p) => in_array(Str::lower($p->name), [$needle, $plain], true));
        if ($exact->count() > 1 && $size !== '') {
            $exact = $exact->filter(fn ($p) => Str::contains(Str::lower($p->name), Str::lower($size)));
        }
        $candidates = $exact->count() ? $exact : $catalogue->filter(function ($p) use ($plain, $size) {
            $n = Str::lower($p->name);

            return $plain !== '' && Str::contains($n, $plain) && ($size === '' || Str::contains($n, Str::lower($size)));
        });

        if ($candidates->isEmpty()) {
            return $base + ['status' => 'not_listed', 'message' => __('Not listed in this store')];
        }
        if ($candidates->count() > 1) {
            return $base + [
                'status' => 'ambiguous',
                'message' => __('Several products match; choose one.'),
                'candidates' => $candidates->take(5)->map(fn ($p) => $this->productPayload($p))->values(),
            ];
        }

        $product = $candidates->first();
        $payload = $base + ['product' => $this->productPayload($product)];

        $qty = filter_var($qtyRaw, FILTER_VALIDATE_INT);
        if ($qty === false || $qty < 1 || $qty > 100000) {
            return $payload + ['status' => 'invalid_quantity', 'message' => __('Enter a whole quantity of at least 1.')];
        }

        $units = $product->sellingUnits();
        $unit = $units[0];
        if ($unitIn !== '') {
            $found = collect($units)->first(fn ($u) => Str::lower($u['unit_label']) === Str::lower($unitIn));
            if (! $found) {
                return $payload + [
                    'status' => 'unit_not_registered',
                    'quantity' => $qty,
                    'message' => __('":unit" is not a unit this store sells for this product.', ['unit' => $unitIn]),
                ];
            }
            $unit = $found;
        }

        return $payload + ['status' => 'matched', 'quantity' => $qty, 'unit' => $unit];
    }

    private function productPayload(Product $p): array
    {
        return [
            'id' => $p->id,
            'name' => $p->name,
            'unit' => $p->unit,
            'selling_price' => (float) $p->selling_price,
            'in_stock' => (int) $p->quantity > 0,
            'units' => $p->sellingUnits(),
        ];
    }
}
