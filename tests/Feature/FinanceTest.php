<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\BankAccount;
use App\Models\BankReconciliation;
use App\Models\BankTransaction;
use App\Models\Business;
use App\Models\Invoice;
use App\Models\JournalEntry;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class FinanceTest extends TestCase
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

    public function test_list_chart_of_accounts(): void
    {
        Account::create([
            'business_id' => $this->business->id,
            'code' => '1000',
            'name' => 'Cash',
            'type' => 'asset',
            'is_active' => true,
        ]);
        Account::create([
            'business_id' => $this->business->id,
            'code' => '2000',
            'name' => 'Accounts Payable',
            'type' => 'liability',
            'is_active' => true,
        ]);

        $response = $this->actingAs($this->owner)
            ->getJson('/api/owner/finance/accounts');

        $response->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.code', '1000')
            ->assertJsonPath('data.1.code', '2000');
    }

    public function test_create_journal_entry(): void
    {
        $debitAccount = Account::create([
            'business_id' => $this->business->id,
            'code' => '1000',
            'name' => 'Cash',
            'type' => 'asset',
            'is_active' => true,
        ]);
        $creditAccount = Account::create([
            'business_id' => $this->business->id,
            'code' => '4000',
            'name' => 'Sales Revenue',
            'type' => 'revenue',
            'is_active' => true,
        ]);

        $response = $this->actingAs($this->owner)
            ->postJson('/api/owner/finance/journal', [
                'date' => '2026-01-15',
                'description' => 'Cash sale',
                'reference' => 'JE-001',
                'lines' => [
                    ['account_id' => $debitAccount->id, 'debit' => 5000, 'credit' => 0],
                    ['account_id' => $creditAccount->id, 'debit' => 0, 'credit' => 5000],
                ],
            ]);

        $response->assertStatus(201)
            ->assertJsonPath('description', 'Cash sale')
            ->assertJsonPath('total_debit', '5000.00');

        $this->assertDatabaseHas('journal_entries', [
            'business_id' => $this->business->id,
            'description' => 'Cash sale',
        ]);
    }

    public function test_create_journal_entry_rejects_unbalanced(): void
    {
        $account = Account::create([
            'business_id' => $this->business->id,
            'code' => '1000',
            'name' => 'Cash',
            'type' => 'asset',
            'is_active' => true,
        ]);

        $response = $this->actingAs($this->owner)
            ->postJson('/api/owner/finance/journal', [
                'date' => '2026-01-15',
                'description' => 'Unbalanced entry',
                'lines' => [
                    ['account_id' => $account->id, 'debit' => 5000, 'credit' => 0],
                    ['account_id' => $account->id, 'debit' => 0, 'credit' => 3000],
                ],
            ]);

        $response->assertStatus(422);
    }

    public function test_create_invoice(): void
    {
        $response = $this->actingAs($this->owner)
            ->postJson('/api/owner/finance/invoices', [
                'invoice_number' => 'INV-001',
                'date' => '2026-01-15',
                'due_date' => '2026-02-15',
                'notes' => 'Test invoice',
                'items' => [
                    ['description' => 'Product A', 'quantity' => 2, 'unit_price' => 1000, 'tax_rate' => 0],
                    ['description' => 'Product B', 'quantity' => 1, 'unit_price' => 2500, 'tax_rate' => 0],
                ],
            ]);

        $response->assertStatus(201)
            ->assertJsonPath('invoice_number', 'INV-001')
            ->assertJsonPath('status', 'draft');

        $this->assertDatabaseHas('invoices', [
            'business_id' => $this->business->id,
            'invoice_number' => 'INV-001',
            'status' => 'draft',
        ]);
    }

    public function test_list_invoices_with_customer(): void
    {
        $customer = \App\Models\Customer::create([
            'business_id' => $this->business->id,
            'customer_code' => 'CUS-001',
            'full_name' => 'Halima Hassan',
            'phone' => '0712345678',
        ]);

        Invoice::create([
            'business_id' => $this->business->id,
            'customer_id' => $customer->id,
            'invoice_number' => 'INV-002',
            'date' => now()->toDateString(),
            'due_date' => now()->addDays(14)->toDateString(),
            'subtotal' => 2000,
            'tax_amount' => 0,
            'total' => 2000,
            'status' => 'draft',
        ]);

        $response = $this->actingAs($this->owner)
            ->getJson('/api/owner/finance/invoices');

        $response->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.invoice_number', 'INV-002');
    }

    public function test_finance_report_profit_loss(): void
    {
        $response = $this->actingAs($this->owner)
            ->getJson('/api/owner/finance/reports/profit-loss');

        $response->assertOk()
            ->assertJsonStructure([
                'period' => ['from', 'to'],
                'revenues',
                'expenses',
                'total_revenue',
                'total_expenses',
                'net_income',
            ]);
    }

    public function test_delete_fixed_asset(): void
    {
        $categoryAsset = \App\Models\Account::create([
            'business_id' => $this->business->id,
            'code' => '1500',
            'name' => 'Equipment',
            'type' => 'asset',
            'is_active' => true,
        ]);
        $deprAsset = \App\Models\Account::create([
            'business_id' => $this->business->id,
            'code' => '1700',
            'name' => 'Accumulated Depreciation',
            'type' => 'asset',
            'is_active' => true,
        ]);
        $asset = \App\Models\FixedAsset::create([
            'business_id' => $this->business->id,
            'asset_code' => 'FA-001',
            'name' => 'Motorbike',
            'category_account_id' => $categoryAsset->id,
            'depreciation_account_id' => $deprAsset->id,
            'purchase_date' => '2026-01-01',
            'purchase_price' => 5000000,
            'salvage_value' => 0,
            'useful_life_months' => 36,
            'depreciation_method' => 'straight_line',
            'status' => 'active',
        ]);

        $response = $this->actingAs($this->owner)
            ->deleteJson('/api/owner/finance/fixed-assets/' . $asset->id);

        $response->assertOk()
            ->assertJsonPath('message', 'Fixed asset deleted');

        $this->assertSoftDeleted('fixed_assets', ['id' => $asset->id]);
    }

    public function test_reconcile_rejects_transactions_from_other_bank_account(): void
    {
        $account = Account::create([
            'business_id' => $this->business->id,
            'code' => '1010',
            'name' => 'Bank',
            'type' => 'asset',
            'is_active' => true,
        ]);

        $bankA = BankAccount::create([
            'business_id' => $this->business->id,
            'account_id' => $account->id,
            'bank_name' => 'Bank A',
            'account_name' => 'Main A',
            'account_number' => 'A-001',
            'balance' => 1000,
            'is_active' => true,
        ]);
        $bankB = BankAccount::create([
            'business_id' => $this->business->id,
            'account_id' => $account->id,
            'bank_name' => 'Bank B',
            'account_name' => 'Main B',
            'account_number' => 'B-001',
            'balance' => 500,
            'is_active' => true,
        ]);

        $ownTx = BankTransaction::create([
            'bank_account_id' => $bankA->id,
            'date' => '2026-01-10',
            'description' => 'Own tx',
            'debit' => 100,
            'credit' => 0,
            'balance_after' => 900,
            'is_reconciled' => false,
        ]);
        $foreignTx = BankTransaction::create([
            'bank_account_id' => $bankB->id,
            'date' => '2026-01-10',
            'description' => 'Foreign tx',
            'debit' => 200,
            'credit' => 0,
            'balance_after' => 300,
            'is_reconciled' => false,
        ]);

        $reconciliation = BankReconciliation::create([
            'business_id' => $this->business->id,
            'bank_account_id' => $bankA->id,
            'reconciliation_date' => '2026-01-31',
            'statement_balance' => 900,
            'book_balance' => 1000,
            'difference' => -100,
            'status' => 'draft',
        ]);

        $response = $this->actingAs($this->owner)
            ->postJson("/api/owner/finance/bank-reconciliations/{$reconciliation->id}/reconcile", [
                'transaction_ids' => [$ownTx->id, $foreignTx->id],
            ]);

        $response->assertStatus(422);
        $this->assertDatabaseHas('bank_transactions', ['id' => $ownTx->id, 'is_reconciled' => false]);
        $this->assertDatabaseHas('bank_transactions', ['id' => $foreignTx->id, 'is_reconciled' => false]);
        $this->assertDatabaseHas('bank_reconciliations', ['id' => $reconciliation->id, 'status' => 'draft']);
    }

    public function test_update_fiscal_period(): void
    {
        $period = \App\Models\FiscalPeriod::create([
            'business_id' => $this->business->id,
            'name' => 'Q1 2026',
            'start_date' => '2026-01-01',
            'end_date' => '2026-03-31',
            'status' => 'open',
        ]);

        $response = $this->actingAs($this->owner)
            ->putJson('/api/owner/finance/fiscal-periods/' . $period->id, [
                'name' => 'Q1 2026 Renamed',
                'end_date' => '2026-04-01',
            ]);

        $response->assertOk()
            ->assertJsonPath('name', 'Q1 2026 Renamed')
            ->assertJsonPath('end_date', '2026-04-01');

        $this->assertDatabaseHas('fiscal_periods', [
            'id' => $period->id,
            'name' => 'Q1 2026 Renamed',
        ]);
    }

    public function test_cannot_update_closed_fiscal_period(): void
    {
        $period = \App\Models\FiscalPeriod::create([
            'business_id' => $this->business->id,
            'name' => 'Q4 2025',
            'start_date' => '2025-10-01',
            'end_date' => '2025-12-31',
            'status' => 'closed',
        ]);

        $response = $this->actingAs($this->owner)
            ->putJson('/api/owner/finance/fiscal-periods/' . $period->id, ['name' => 'Nope']);

        $response->assertStatus(422);
        $this->assertDatabaseHas('fiscal_periods', ['id' => $period->id, 'name' => 'Q4 2025']);
    }

    public function test_unauthenticated_user_cannot_access_finance(): void
    {
        $response = $this->getJson('/api/owner/finance/accounts');

        $response->assertStatus(401);
    }

    public function test_non_owner_cannot_access_finance(): void
    {
        $customer = User::factory()->create(['role' => 'customer', 'is_active' => true]);

        $response = $this->actingAs($customer)
            ->getJson('/api/owner/finance/accounts');

        $response->assertStatus(403);
    }
}
