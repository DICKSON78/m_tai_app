<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Business;
use App\Models\Investment;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class InvestmentController extends Controller
{
    const TYPE_LABELS = [
        'investment_account' => 'Akaunti ya Uwekezaji',
        'life_insurance' => 'Bima ya Maisha',
        'normal_savings' => 'Akiba ya Kawaida',
        'wallet' => 'Mtandao (Wallet)',
        'bata_account' => 'Akaunti ya BATA',
    ];

    protected function allocations()
    {
        $cfg = config('mtai.savings_allocation', []);

        return [
            'investment_account' => (int) ($cfg['investment'] ?? 50),
            'life_insurance' => (int) ($cfg['life_insurance'] ?? 20),
            'normal_savings' => (int) ($cfg['savings'] ?? 15),
            'wallet' => (int) ($cfg['wallet'] ?? 5),
            'bata_account' => (int) ($cfg['bata'] ?? 10),
        ];
    }

    public function index(Request $request, Business $business)
    {
        $this->authorizeBusiness($request, $business);

        $investments = $business->investments()
            ->orderBy('created_at', 'desc')
            ->paginate($request->per_page ?? 20);

        $totals = $business->investments()
            ->selectRaw('type, SUM(amount) as total')
            ->groupBy('type')
            ->pluck('total', 'type')
            ->toArray();

        $grandTotal = array_sum($totals);

        return response()->json(array_merge($investments->toArray(), [
            'totals' => $totals,
            'grand_total' => $grandTotal,
            'allocations' => $this->allocations(),
            'type_labels' => self::TYPE_LABELS,
        ]));
    }

    public function allocate(Request $request, Business $business)
    {
        $this->authorizeBusiness($request, $business);

        $validated = $request->validate([
            'amount' => 'required|numeric|min:1',
            'date' => 'nullable|date',
            'description' => 'nullable|string|max:500',
        ]);

        $amount = $validated['amount'];
        $date = $validated['date'] ?? now()->toDateString();
        $description = $validated['description'] ?? 'Ugawaji wa mapato';

        $created = [];

        DB::transaction(function () use ($business, $amount, $date, $description, &$created) {
            foreach ($this->allocations() as $type => $percent) {
                $allocated = round($amount * $percent / 100, 2);
                if ($allocated > 0) {
                    $inv = $business->investments()->create([
                        'amount' => $allocated,
                        'type' => $type,
                        'date' => $date,
                        'description' => "{$description} - {$percent}% = TZS " . number_format($allocated),
                    ]);
                    $created[] = $inv;
                }
            }
        });

        return response()->json([
            'message' => __('Amount distributed successfully.'),
            'total_amount' => $amount,
            'investments' => $created,
        ], 201);
    }

    public function store(Request $request, Business $business)
    {
        $this->authorizeBusiness($request, $business);

        $validated = $request->validate([
            'amount' => 'required|numeric|min:0.01',
            'type' => 'required|in:investment_account,life_insurance,normal_savings,wallet,bata_account',
            'description' => 'nullable|string|max:500',
            'date' => 'nullable|date',
        ]);

        $investment = $business->investments()->create([
            'amount' => $validated['amount'],
            'type' => $validated['type'],
            'description' => $validated['description'] ?? null,
            'date' => $validated['date'] ?? now()->toDateString(),
        ]);

        return response()->json([
            'message' => 'Uwekezaji umerekodwa kwa mafanikio.',
            'investment' => $investment,
        ], 201);
    }

    public function destroy(Request $request, Business $business, Investment $investment)
    {
        $this->authorizeBusiness($request, $business);

        if ($investment->business_id !== $business->id) {
            abort(403, __('You do not have permission to delete this investment.'));
        }

        $investment->delete();

        return response()->json(['message' => 'Uwekezaji umefutwa.']);
    }

    protected function authorizeBusiness(Request $request, Business $business)
    {
        if ($business->user_id !== $request->user()->id) {
            abort(403, __('You do not have permission to perform this action.'));
        }
    }
}
