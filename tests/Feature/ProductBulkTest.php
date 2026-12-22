<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Tests\TestCase;

class ProductBulkTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;
    private Business $business;

    protected function setUp(): void
    {
        parent::setUp();
        $this->owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $this->business = Business::factory()->create(['user_id' => $this->owner->id]);
        $this->owner->update(['current_business_id' => $this->business->id]);
    }

    private function url(string $suffix): string
    {
        return "/api/owner/businesses/{$this->business->id}/products/{$suffix}";
    }

    public function test_finds_product_by_barcode_or_sku(): void
    {
        $p = Product::factory()->create(['business_id' => $this->business->id, 'barcode' => '6201234567890', 'sku' => 'MCH-5']);
        $this->actingAs($this->owner, 'sanctum')->getJson($this->url('barcode/6201234567890'))->assertOk()->assertJsonPath('id', $p->id);
        $this->actingAs($this->owner, 'sanctum')->getJson($this->url('barcode/MCH-5'))->assertOk()->assertJsonPath('id', $p->id);
        $this->actingAs($this->owner, 'sanctum')->getJson($this->url('barcode/000'))->assertNotFound();

        $other = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $this->actingAs($other, 'sanctum')->getJson($this->url('barcode/6201234567890'))->assertForbidden();
    }

    public function test_bulk_add_creates_valid_rows_and_reports_the_rest(): void
    {
        Product::factory()->create(['business_id' => $this->business->id, 'sku' => 'TAKEN']);

        $res = $this->actingAs($this->owner, 'sanctum')->postJson($this->url('bulk'), ['items' => [
            ['name' => 'Sukari 1kg', 'selling_price' => 3500, 'quantity' => 10, 'barcode' => '111'],
            ['name' => 'Chumvi', 'selling_price' => 'abc'],
            ['name' => 'Dup', 'selling_price' => 100, 'sku' => 'taken'],
            ['name' => 'Same code', 'selling_price' => 100, 'barcode' => '111'],
            ['name' => 'Unga', 'selling_price' => '2,500', 'category' => 'Groceries'],
        ]])->assertCreated();

        $res->assertJsonPath('created', 2);
        $this->assertSame([2, 3, 4], array_column($res->json('skipped'), 'row'));
        $sukari = Product::where('name', 'Sukari 1kg')->first();
        $this->assertSame(10, (int) $sukari->quantity);
        $this->assertTrue((bool) $sukari->is_published);
        $this->assertSame('Groceries', Product::where('name', 'Unga')->first()->category->name);
    }

    public function test_import_csv_and_template(): void
    {
        $tpl = $this->actingAs($this->owner, 'sanctum')->get($this->url('import-template'))->assertOk();
        $this->assertStringStartsWith('name,selling_price', $tpl->getContent());

        $csv = "Name,Price,Cost,Qty,Unit,SKU,Barcode,Category\n"
            ."Mchele 5kg,15000,12000,20,pcs,MCH-5KG,620123,Groceries\n"
            .",,,,,,,\n"
            ."No price,,,,,,,\n"
            ."Maji 1L,1000,700,48,btl,,,Drinks\n";
        $file = UploadedFile::fake()->createWithContent('products.csv', $csv);

        $res = $this->actingAs($this->owner, 'sanctum')
            ->post($this->url('import'), ['file' => $file], ['Accept' => 'application/json'])
            ->assertCreated();
        $res->assertJsonPath('created', 2);
        $res->assertJsonPath('skipped.0.row', 4);
        $this->assertSame(20, (int) Product::where('sku', 'MCH-5KG')->value('quantity'));

        $bad = UploadedFile::fake()->createWithContent('x.csv', "foo,bar\n1,2\n");
        $this->actingAs($this->owner, 'sanctum')->post($this->url('import'), ['file' => $bad], ['Accept' => 'application/json'])->assertStatus(422);
    }

    public function test_index_search_matches_sku_and_barcode(): void
    {
        $p = Product::factory()->create(['business_id' => $this->business->id, 'name' => 'Kitu', 'barcode' => '999888', 'sku' => 'KT-1']);
        $this->actingAs($this->owner, 'sanctum')->getJson("/api/owner/businesses/{$this->business->id}/products?search=999888")->assertJsonPath('data.0.id', $p->id);
        $this->actingAs($this->owner, 'sanctum')->getJson("/api/owner/businesses/{$this->business->id}/products?search=KT-1")->assertJsonPath('data.0.id', $p->id);
    }

    public function test_import_xlsx(): void
    {
        $book = new \PhpOffice\PhpSpreadsheet\Spreadsheet();
        $book->getActiveSheet()->fromArray([
            ['name', 'selling_price', 'quantity'],
            ['Soda 500ml', 1000, 24],
            ['Biskuti', 500, 60],
        ]);
        $path = tempnam(sys_get_temp_dir(), 'imp').'.xlsx';
        (new \PhpOffice\PhpSpreadsheet\Writer\Xlsx($book))->save($path);
        $file = new UploadedFile($path, 'products.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', null, true);

        $this->actingAs($this->owner, 'sanctum')
            ->post($this->url('import'), ['file' => $file], ['Accept' => 'application/json'])
            ->assertCreated()->assertJsonPath('created', 2);
        $this->assertSame(24, (int) Product::where('name', 'Soda 500ml')->value('quantity'));
    }
}
