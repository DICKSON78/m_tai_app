<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\HrEmployee;
use App\Models\Attendance;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class HrTest extends TestCase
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

    private function createEmployee(array $overrides = []): HrEmployee
    {
        return HrEmployee::create(array_merge([
            'business_id' => $this->business->id,
            'employee_number' => 'EMP-' . strtoupper(uniqid()),
            'first_name' => fake()->firstName(),
            'last_name' => fake()->lastName(),
            'email' => fake()->unique()->safeEmail(),
            'position' => 'Staff',
            'hire_date' => now()->toDateString(),
            'base_salary' => 300000,
            'status' => 'active',
        ], $overrides));
    }

    public function test_list_employees(): void
    {
        $this->createEmployee(['employee_number' => 'EMP-001', 'first_name' => 'John']);
        $this->createEmployee(['employee_number' => 'EMP-002', 'first_name' => 'Jane']);

        $response = $this->actingAs($this->owner)
            ->getJson('/api/owner/hr/employees');

        $response->assertOk()
            ->assertJsonCount(2, 'data');
    }

    public function test_create_employee(): void
    {
        $response = $this->actingAs($this->owner)
            ->postJson('/api/owner/hr/employees', [
                'employee_number' => 'EMP-001',
                'first_name' => 'John',
                'last_name' => 'Doe',
                'email' => 'john@example.com',
                'position' => 'Manager',
                'hire_date' => '2026-01-15',
                'base_salary' => 500000,
            ]);

        $response->assertStatus(201)
            ->assertJsonPath('employee_number', 'EMP-001')
            ->assertJsonPath('first_name', 'John');

        $this->assertDatabaseHas('hr_employees', [
            'business_id' => $this->business->id,
            'employee_number' => 'EMP-001',
        ]);
    }

    public function test_list_attendance(): void
    {
        $employee = $this->createEmployee(['employee_number' => 'EMP-001']);
        Attendance::create([
            'employee_id' => $employee->id,
            'date' => '2026-01-15',
            'status' => 'present',
        ]);

        $response = $this->actingAs($this->owner)
            ->getJson('/api/owner/hr/attendance');

        $response->assertOk()
            ->assertJsonCount(1, 'data');
    }

    public function test_create_attendance_record(): void
    {
        $employee = $this->createEmployee(['employee_number' => 'EMP-001']);

        $response = $this->actingAs($this->owner)
            ->postJson('/api/owner/hr/attendance', [
                'employee_id' => $employee->id,
                'date' => '2026-01-15',
                'status' => 'present',
                'clock_in' => '08:00:00',
                'clock_out' => '17:00:00',
                'hours_worked' => 8,
            ]);

        $response->assertStatus(201)
            ->assertJsonPath('status', 'present');

        $this->assertDatabaseHas('attendance', [
            'employee_id' => $employee->id,
            'date' => '2026-01-15',
        ]);
    }

    public function test_unauthenticated_user_cannot_access_hr(): void
    {
        $response = $this->getJson('/api/owner/hr/employees');

        $response->assertStatus(401);
    }

    public function test_non_owner_cannot_access_hr(): void
    {
        $customer = User::factory()->create(['role' => 'customer', 'is_active' => true]);

        $response = $this->actingAs($customer)
            ->getJson('/api/owner/hr/employees');

        $response->assertStatus(403);
    }

    public function test_non_owner_cannot_use_attendance_alias(): void
    {
        $customer = User::factory()->create(['role' => 'customer', 'is_active' => true]);

        $this->actingAs($customer)
            ->getJson('/api/hr/attendance')
            ->assertForbidden();

        $this->actingAs($customer)
            ->postJson('/api/hr/attendance', [
                'employee_id' => 999999,
                'date' => '2026-01-15',
                'status' => 'present',
            ])
            ->assertForbidden();
    }

    public function test_owner_can_use_attendance_alias_for_own_employee(): void
    {
        $employee = $this->createEmployee(['employee_number' => 'EMP-ALIAS']);

        $this->actingAs($this->owner)
            ->getJson('/api/hr/attendance')
            ->assertOk();

        $this->actingAs($this->owner)
            ->postJson('/api/hr/attendance', [
                'employee_id' => $employee->id,
                'date' => '2026-01-16',
                'status' => 'present',
            ])
            ->assertCreated();

        $this->assertDatabaseHas('attendance', [
            'employee_id' => $employee->id,
            'date' => '2026-01-16',
        ]);
    }

    public function test_owner_cannot_create_attendance_for_foreign_employee(): void
    {
        $otherBusiness = Business::factory()->create([
            'user_id' => User::factory()->create(['role' => 'business_owner', 'is_active' => true])->id,
        ]);
        $foreignEmployee = $this->createEmployee([
            'business_id' => $otherBusiness->id,
            'employee_number' => 'EMP-FOREIGN',
        ]);

        $this->actingAs($this->owner)
            ->postJson('/api/hr/attendance', [
                'employee_id' => $foreignEmployee->id,
                'date' => '2026-01-17',
                'status' => 'present',
            ])
            ->assertForbidden();

        $this->assertDatabaseMissing('attendance', [
            'employee_id' => $foreignEmployee->id,
            'date' => '2026-01-17',
        ]);
    }

    public function test_owner_cannot_clock_in_foreign_employee(): void
    {
        $otherBusiness = Business::factory()->create([
            'user_id' => User::factory()->create(['role' => 'business_owner', 'is_active' => true])->id,
        ]);
        $foreignEmployee = $this->createEmployee([
            'business_id' => $otherBusiness->id,
            'employee_number' => 'EMP-FOREIGN-CLOCKIN',
        ]);

        $this->actingAs($this->owner)
            ->postJson('/api/owner/hr/attendance/clock-in', [
                'employee_id' => $foreignEmployee->id,
            ])
            ->assertForbidden();

        $this->assertDatabaseMissing('attendance', [
            'employee_id' => $foreignEmployee->id,
            'date' => now()->toDateString(),
        ]);
    }

    public function test_owner_cannot_clock_out_foreign_attendance(): void
    {
        $otherBusiness = Business::factory()->create([
            'user_id' => User::factory()->create(['role' => 'business_owner', 'is_active' => true])->id,
        ]);
        $foreignEmployee = $this->createEmployee([
            'business_id' => $otherBusiness->id,
            'employee_number' => 'EMP-FOREIGN-CLOCKOUT',
        ]);
        $foreignAttendance = Attendance::create([
            'employee_id' => $foreignEmployee->id,
            'date' => now()->toDateString(),
            'clock_in' => '08:00:00',
            'status' => 'present',
        ]);

        $this->actingAs($this->owner)
            ->postJson("/api/owner/hr/attendance/{$foreignAttendance->id}/clock-out")
            ->assertForbidden();

        $this->assertDatabaseHas('attendance', [
            'id' => $foreignAttendance->id,
            'clock_out' => null,
        ]);
    }
}
