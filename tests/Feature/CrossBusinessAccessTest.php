<?php

namespace Tests\Feature;

use App\Models\Benefit;
use App\Models\Business;
use App\Models\HrDepartment;
use App\Models\HrEmployee;
use App\Models\JobPosting;
use App\Models\Lead;
use App\Models\LeaveType;
use App\Models\Product;
use App\Models\TrainingProgram;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** One shop owner must never read, change or delete another shop's records. */
class CrossBusinessAccessTest extends TestCase
{
    use RefreshDatabase;

    private User $victim;
    private User $intruder;
    private Business $shop;
    private Business $otherShop;

    protected function setUp(): void
    {
        parent::setUp();
        $this->victim = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $this->shop = Business::factory()->create(['user_id' => $this->victim->id]);
        $this->victim->update(['current_business_id' => $this->shop->id]);

        $this->intruder = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $this->otherShop = Business::factory()->create(['user_id' => $this->intruder->id]);
        $this->intruder->update(['current_business_id' => $this->otherShop->id]);
    }

    private function employee(Business $b): HrEmployee
    {
        return HrEmployee::create([
            'business_id' => $b->id, 'employee_number' => 'E'.random_int(1000, 9999), 'first_name' => 'A', 'last_name' => 'B',
            'email' => uniqid().'@x.tz', 'position' => 'Clerk', 'hire_date' => now()->toDateString(),
        ]);
    }

    public function test_intruder_cannot_touch_another_shops_records(): void
    {
        $id = $this->shop->id;
        $records = [
            ['hr/departments', HrDepartment::create(['business_id' => $id, 'name' => 'Sales'])],
            ['hr/leave-types', LeaveType::create(['business_id' => $id, 'name' => 'Annual', 'days_per_year' => 21])],
            ['hr/benefits', Benefit::create(['business_id' => $id, 'name' => 'Medical'])],
            ['hr/jobs', JobPosting::create(['business_id' => $id, 'title' => 'Cashier', 'description' => 'x'])],
            ['hr/training', TrainingProgram::create(['business_id' => $id, 'title' => 'Safety'])],
            ['crm/leads', Lead::create(['business_id' => $id, 'name' => 'Lead'])],
        ];

        foreach ($records as [$path, $model]) {
            $url = "/api/owner/{$path}/{$model->id}";
            $this->actingAs($this->intruder, 'sanctum')->putJson($url, ['name' => 'Hacked', 'title' => 'Hacked'])->assertNotFound();
            $this->actingAs($this->intruder, 'sanctum')->deleteJson($url)->assertNotFound();
            $this->assertNotNull($model->fresh(), "$path was deleted by another owner");
        }

        $job = $records[3][1];
        $this->actingAs($this->intruder, 'sanctum')->getJson("/api/owner/hr/jobs/{$job->id}")->assertNotFound();
        $this->actingAs($this->intruder, 'sanctum')->getJson("/api/owner/hr/jobs/{$job->id}/applications")->assertNotFound();

        // The owner still can.
        $dept = $records[0][1];
        $this->actingAs($this->victim, 'sanctum')->putJson("/api/owner/hr/departments/{$dept->id}", ['name' => 'Sales 2'])->assertOk();
    }

    public function test_cannot_enrol_another_shops_employee(): void
    {
        $mine = Benefit::create(['business_id' => $this->otherShop->id, 'name' => 'Medical']);
        $theirs = $this->employee($this->shop);

        $this->actingAs($this->intruder, 'sanctum')
            ->postJson("/api/owner/hr/benefits/{$mine->id}/assign", ['employee_id' => $theirs->id, 'enrollment_date' => now()->toDateString()])
            ->assertUnprocessable();
    }

    public function test_cannot_read_another_shops_stock_history(): void
    {
        $product = Product::factory()->create(['business_id' => $this->shop->id]);
        $this->actingAs($this->intruder, 'sanctum')->getJson("/api/owner/products/{$product->id}/movements")->assertForbidden();
        $this->actingAs($this->victim, 'sanctum')->getJson("/api/owner/products/{$product->id}/movements")->assertOk();
    }
}
