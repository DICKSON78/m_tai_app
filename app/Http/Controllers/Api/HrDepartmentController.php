<?php
namespace App\Http\Controllers\Api;
use App\Http\Controllers\Controller;
use App\Models\HrDepartment;
use App\Models\Business;
use Illuminate\Http\Request;

class HrDepartmentController extends Controller
{
    use \App\Http\Controllers\Concerns\GuardsBusinessRecords;

    public function index(Request $request)
    {
        $businessId = $request->user()->current_business_id ?? $request->user()->businesses()->first()?->id;
        $departments = HrDepartment::where('business_id', $businessId)->withCount('employees')->get();
        return response()->json($departments);
    }

    public function store(Request $request)
    {
        $validated = $request->validate(['name' => 'required|string|max:255', 'description' => 'nullable|string', 'manager_id' => 'nullable|exists:hr_employees,id']);
        $businessId = $request->user()->current_business_id ?? $request->user()->businesses()->first()?->id;
        $this->ensureEmployeesIn((int) $businessId, $validated['manager_id'] ?? null);
        $validated['business_id'] = $businessId;
        $validated['is_active'] = true;
        return response()->json(HrDepartment::create($validated), 201);
    }

    public function update(Request $request, HrDepartment $hrDepartment)
    {
        $this->ensureOwnsBusiness($hrDepartment->business_id);
        $validated = $request->validate(['name' => 'sometimes|string|max:255', 'description' => 'nullable|string', 'manager_id' => 'nullable|exists:hr_employees,id']);
        $this->ensureEmployeesIn($hrDepartment->business_id, $validated['manager_id'] ?? null);
        $hrDepartment->update($validated);
        return response()->json($hrDepartment);
    }

    public function destroy(Request $request, HrDepartment $hrDepartment)
    {
        $this->ensureOwnsBusiness($hrDepartment->business_id);
        $hrDepartment->delete();
        return response()->json(['message' => 'Department deleted']);
    }
}
