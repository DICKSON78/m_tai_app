<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\HrEmployee;
use App\Models\PayrollItem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PayslipPdfTest extends TestCase
{
    use RefreshDatabase;

    private function owner(): User
    {
        $owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $business = Business::factory()->create(['user_id' => $owner->id]);
        $owner->update(['current_business_id' => $business->id]);
        HrEmployee::create([
            'business_id' => $business->id, 'employee_number' => 'E-1', 'first_name' => 'Neema', 'last_name' => 'Juma',
            'email' => 'neema@example.com', 'position' => 'Cashier', 'hire_date' => '2026-01-01', 'base_salary' => 450000,
        ]);

        return $owner->fresh();
    }

    public function test_owner_downloads_a_payslip_pdf_and_others_cannot(): void
    {
        $owner = $this->owner();
        $this->actingAs($owner, 'sanctum')->postJson('/api/owner/hr/payrolls/generate', [
            'name' => 'December 2026', 'period_start' => '2026-12-01', 'period_end' => '2026-12-31', 'payment_date' => '2026-12-31',
        ])->assertCreated();
        $item = PayrollItem::firstOrFail();

        $this->actingAs($owner, 'sanctum')->putJson("/api/owner/hr/payrolls/items/{$item->id}", [
            'allowances' => 50000, 'tax_deduction' => 30000,
        ])->assertOk()->assertJsonPath('net_pay', '470000.00');

        $res = $this->actingAs($owner, 'sanctum')->get("/api/owner/hr/payrolls/items/{$item->id}/pdf")->assertOk();
        $this->assertSame('application/pdf', $res->headers->get('content-type'));
        $this->assertStringStartsWith('%PDF', $res->getContent());
        $this->assertStringContainsString('payslip-neema-juma-2026-12.pdf', $res->headers->get('content-disposition'));

        $other = $this->owner();
        $this->actingAs($other, 'sanctum')->get("/api/owner/hr/payrolls/items/{$item->id}/pdf")->assertNotFound();
        $this->actingAs($other, 'sanctum')->putJson("/api/owner/hr/payrolls/items/{$item->id}", ['bonuses' => 999999])->assertNotFound();
        $this->assertSame('0.00', $item->fresh()->bonuses);
    }
}
