<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Business;
use App\Models\Category;
use App\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use PhpOffice\PhpSpreadsheet\IOFactory;

/**
 * The POS ways of adding products: find one by its scanned barcode, add many
 * at once (bulk sheet) and import a CSV/Excel file.
 */
class ProductBulkController extends Controller
{
    /** Columns a row may carry; the first name of each list is the canonical one. */
    private const COLUMNS = [
        'name' => ['name', 'product', 'product name', 'jina', 'bidhaa'],
        'selling_price' => ['selling_price', 'selling price', 'price', 'bei', 'bei ya kuuza'],
        'buying_price' => ['buying_price', 'buying price', 'cost', 'bei ya kununua'],
        'wholesale_price' => ['wholesale_price', 'wholesale price', 'bei ya jumla'],
        'quantity' => ['quantity', 'qty', 'stock', 'idadi', 'stoo'],
        'unit' => ['unit', 'kipimo'],
        'sku' => ['sku'],
        'barcode' => ['barcode'],
        'category' => ['category', 'aina', 'kundi'],
        'low_stock_threshold' => ['low_stock_threshold', 'low stock', 'low stock alert'],
        'description' => ['description', 'maelezo'],
    ];

    private const TEMPLATE_HEADER = ['name', 'selling_price', 'buying_price', 'quantity', 'unit', 'sku', 'barcode', 'category'];

    /** GET products/barcode/{code}: the product whose barcode (or SKU) is exactly this. */
    public function byBarcode(Request $request, Business $business, string $code)
    {
        $this->authorizeOwner($request, $business);
        $code = trim($code);

        $product = $business->products()->with('category:id,name')->where('barcode', $code)->first()
            ?? $business->products()->with('category:id,name')->where('sku', $code)->first();

        if (! $product) {
            return response()->json(['message' => __('No product has this barcode.')], 404);
        }

        return response()->json($product);
    }

    /** POST products/bulk {items: [{name, selling_price, quantity, ...}]} */
    public function bulk(Request $request, Business $business)
    {
        $this->authorizeOwner($request, $business);
        $data = $request->validate([
            'items' => 'required|array|min:1|max:200',
            'items.*' => 'array',
        ]);

        return response()->json($this->createRows($request, $business, $data['items'], 1), 201);
    }

    /** POST products/import (file: csv / xlsx / xls) */
    public function import(Request $request, Business $business)
    {
        $this->authorizeOwner($request, $business);
        $request->validate(['file' => 'required|file|max:5120|mimes:csv,txt,xlsx,xls']);

        try {
            $sheet = IOFactory::load($request->file('file')->getRealPath())->getActiveSheet();
            $table = $sheet->toArray(null, true, false, false);
        } catch (\Throwable $e) {
            return response()->json(['message' => __('Could not read this file. Use the CSV or Excel template.')], 422);
        }

        $header = array_map(fn ($h) => Str::lower(trim((string) $h)), array_shift($table) ?? []);
        $map = [];
        foreach ($header as $i => $h) {
            foreach (self::COLUMNS as $key => $names) {
                if (in_array($h, $names, true) && ! isset($map[$key])) {
                    $map[$key] = $i;
                }
            }
        }
        if (! isset($map['name'], $map['selling_price'])) {
            return response()->json([
                'message' => __('The first row must name the columns; "name" and "selling_price" are required.'),
            ], 422);
        }

        $rows = [];
        foreach ($table as $cells) {
            if (collect($cells)->filter(fn ($c) => trim((string) $c) !== '')->isEmpty()) {
                $rows[] = null; // keep row numbers right; blank rows are skipped silently

                continue;
            }
            $row = [];
            foreach ($map as $key => $i) {
                $row[$key] = isset($cells[$i]) ? trim((string) $cells[$i]) : null;
            }
            $rows[] = $row;
        }
        if (count(array_filter($rows)) > 1000) {
            return response()->json(['message' => __('Import at most 1000 products at a time.')], 422);
        }

        // Spreadsheet row 1 is the header, so data starts at row 2.
        return response()->json($this->createRows($request, $business, $rows, 2), 201);
    }

    /** GET products/import-template: CSV with the expected columns and one example row. */
    public function template(Request $request, Business $business)
    {
        $this->authorizeOwner($request, $business);
        $csv = implode(',', self::TEMPLATE_HEADER)."\n"
            ."Mchele 5kg,15000,12000,20,pcs,MCH-5KG,6201234567890,Groceries\n";

        return response($csv, 200, [
            'Content-Type' => 'text/csv',
            'Content-Disposition' => 'attachment; filename="products-template.csv"',
        ]);
    }

    /**
     * Create one product per row. Bad rows and duplicates (same SKU or
     * barcode as an existing product, or earlier in the same batch) are
     * reported and skipped; the rest are created.
     *
     * @param  array<int, array<string, mixed>|null>  $rows
     */
    private function createRows(Request $request, Business $business, array $rows, int $firstRowNumber): array
    {
        $existingSku = $business->products()->whereNotNull('sku')->pluck('sku')->map(fn ($s) => Str::lower($s))->flip();
        $existingBarcode = $business->products()->whereNotNull('barcode')->pluck('barcode')->flip();
        $categories = $business->categories()->get(['id', 'name'])->keyBy(fn ($c) => Str::lower($c->name));

        $created = [];
        $skipped = [];

        DB::transaction(function () use ($request, $business, $rows, $firstRowNumber, &$existingSku, &$existingBarcode, &$categories, &$created, &$skipped) {
            foreach ($rows as $index => $row) {
                if ($row === null) {
                    continue;
                }
                $line = $index + $firstRowNumber;
                $row = array_map(fn ($v) => is_string($v) ? trim($v) : $v, $row);
                foreach (['selling_price', 'buying_price', 'wholesale_price'] as $money) {
                    if (isset($row[$money]) && is_string($row[$money])) {
                        $row[$money] = str_replace([',', ' ', 'TZS', 'tzs'], '', $row[$money]);
                    }
                }

                $v = Validator::make($row, [
                    'name' => 'required|string|max:255',
                    'selling_price' => 'required|numeric|min:0',
                    'buying_price' => 'nullable|numeric|min:0',
                    'wholesale_price' => 'nullable|numeric|min:0',
                    'quantity' => 'nullable|integer|min:0',
                    'unit' => 'nullable|string|max:50',
                    'sku' => 'nullable|string|max:255',
                    'barcode' => 'nullable|string|max:255',
                    'category' => 'nullable|string|max:255',
                    'category_id' => 'nullable|integer',
                    'low_stock_threshold' => 'nullable|integer|min:0',
                    'description' => 'nullable|string|max:2000',
                ]);
                if ($v->fails()) {
                    $skipped[] = ['row' => $line, 'name' => $row['name'] ?? '', 'reason' => $v->errors()->first()];

                    continue;
                }
                $d = $v->validated();

                $sku = filled($d['sku'] ?? null) ? $d['sku'] : null;
                $barcode = filled($d['barcode'] ?? null) ? $d['barcode'] : null;
                if ($sku && $existingSku->has(Str::lower($sku))) {
                    $skipped[] = ['row' => $line, 'name' => $d['name'], 'reason' => __('SKU :sku is already used.', ['sku' => $sku])];

                    continue;
                }
                if ($barcode && $existingBarcode->has($barcode)) {
                    $skipped[] = ['row' => $line, 'name' => $d['name'], 'reason' => __('Barcode :code is already used.', ['code' => $barcode])];

                    continue;
                }

                $categoryId = null;
                if (! empty($d['category_id']) && $categories->firstWhere('id', (int) $d['category_id'])) {
                    $categoryId = (int) $d['category_id'];
                } elseif (filled($d['category'] ?? null)) {
                    $key = Str::lower($d['category']);
                    if (! $categories->has($key)) {
                        $categories[$key] = Category::create([
                            'business_id' => $business->id,
                            'name' => $d['category'],
                            'slug' => Str::slug($d['category']).'-'.Str::lower(Str::random(5)),
                        ]);
                    }
                    $categoryId = $categories[$key]->id;
                }

                $product = Product::create(array_filter([
                    'business_id' => $business->id,
                    'category_id' => $categoryId,
                    'name' => $d['name'],
                    'slug' => Str::slug($d['name']).'-'.Str::random(5),
                    'sku' => $sku,
                    'barcode' => $barcode,
                    'description' => $d['description'] ?? null,
                    'selling_price' => $d['selling_price'],
                    'buying_price' => $d['buying_price'] ?? 0,
                    'wholesale_price' => $d['wholesale_price'] ?? null,
                    'quantity' => (int) ($d['quantity'] ?? 0),
                    'unit' => filled($d['unit'] ?? null) ? $d['unit'] : 'pcs',
                    'low_stock_threshold' => $d['low_stock_threshold'] ?? null,
                    'is_published' => true,
                    'is_draft' => false,
                ], fn ($value) => $value !== null));

                if ($sku) {
                    $existingSku[Str::lower($sku)] = true;
                }
                if ($barcode) {
                    $existingBarcode[$barcode] = true;
                }
                $created[] = ['id' => $product->id, 'name' => $product->name];
            }
        });

        return [
            'created' => count($created),
            'skipped' => $skipped,
            'products' => $created,
        ];
    }

    private function authorizeOwner(Request $request, Business $business): void
    {
        if ($business->user_id !== $request->user()->id) {
            abort(403, __('You do not have permission'));
        }
    }
}
