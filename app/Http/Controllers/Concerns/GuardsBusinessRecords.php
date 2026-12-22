<?php

namespace App\Http\Controllers\Concerns;

use App\Models\HrEmployee;

/**
 * Stops one shop owner from reading or changing another shop's records
 * through a guessed id. Admins may act on any shop.
 */
trait GuardsBusinessRecords
{
    protected function ensureOwnsBusiness(?int $businessId): void
    {
        $user = request()->user();
        if (! $user) {
            abort(401);
        }
        if ($user->role === 'admin') {
            return;
        }
        if (! $businessId || ! $user->businesses()->whereKey($businessId)->exists()) {
            abort(404);
        }
    }

    /** The HR employees given in a form must work at the same shop. */
    protected function ensureEmployeesIn(int $businessId, ...$employeeIds): void
    {
        $ids = array_values(array_unique(array_filter($employeeIds, fn ($id) => $id !== null && $id !== '')));
        if (! $ids) {
            return;
        }
        $found = HrEmployee::where('business_id', $businessId)->whereIn('id', $ids)->count();
        if ($found !== count($ids)) {
            abort(response()->json([
                'message' => __('The selected employee does not work at this business.'),
                'errors' => ['employee_id' => [__('The selected employee does not work at this business.')]],
            ], 422));
        }
    }
}
