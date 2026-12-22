<?php

use App\Http\Controllers\Api\AdminController;
use App\Http\Controllers\Api\AuditLogController;
use App\Http\Controllers\Api\AuthApiController;
use App\Http\Controllers\Api\BarcodeController;
use App\Http\Controllers\Api\BusinessController;
use App\Http\Controllers\Api\BusinessProjectController;
use App\Http\Controllers\Api\CartController;
use App\Http\Controllers\Api\CategoryController;
use App\Http\Controllers\Api\CostCenterController;
use App\Http\Controllers\Api\CouponController;
use App\Http\Controllers\Api\CreditSaleController;
use App\Http\Controllers\Api\CrmController;
use App\Http\Controllers\Api\CurrencyController;
use App\Http\Controllers\Api\CustomerController;
use App\Http\Controllers\Api\DashboardApiController;
use App\Http\Controllers\Api\DeliveryController;
use App\Http\Controllers\Api\DeliveryRequestController;
use App\Http\Controllers\Api\Du4meController;
use App\Http\Controllers\Api\IncidentController;
use App\Http\Controllers\Api\OrderClaimController;
use App\Http\Controllers\Api\SavedOrderController;
use App\Http\Controllers\Api\EmployeeController;
use App\Http\Controllers\Api\EmployeeDataController;
use App\Http\Controllers\Api\ExpenseController;
use App\Http\Controllers\Api\ExportController;
use App\Http\Controllers\Api\FinanceAccountController;
use App\Http\Controllers\Api\FinanceBankController;
use App\Http\Controllers\Api\FinanceBillController;
use App\Http\Controllers\Api\FinanceBudgetController;
use App\Http\Controllers\Api\FinanceInvoiceController;
use App\Http\Controllers\Api\FinanceJournalController;
use App\Http\Controllers\Api\FinanceReportController;
use App\Http\Controllers\Api\FinanceTaxController;
use App\Http\Controllers\Api\FiscalPeriodController;
use App\Http\Controllers\Api\FiscalYearController;
use App\Http\Controllers\Api\FixedAssetController;
use App\Http\Controllers\Api\BankReconciliationController;
use App\Http\Controllers\Api\GeneralLedgerController;
use App\Http\Controllers\Api\HrAttendanceController;
use App\Http\Controllers\Api\HrBenefitController;
use App\Http\Controllers\Api\HrDepartmentController;
use App\Http\Controllers\Api\HrEmployeeController;
use App\Http\Controllers\Api\HrLeaveController;
use App\Http\Controllers\Api\HrPayrollController;
use App\Http\Controllers\Api\HrPerformanceController;
use App\Http\Controllers\Api\HrRecruitmentController;
use App\Http\Controllers\Api\HrTrainingController;
use App\Http\Controllers\Api\ImportGoodController;
use App\Http\Controllers\Api\LocationController;
use App\Http\Controllers\Api\InventoryController;
use App\Http\Controllers\Api\InvestmentController;
use App\Http\Controllers\Api\LoanController;
use App\Http\Controllers\Api\ManufacturingController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\OrderController;
use App\Http\Controllers\Api\ProductController;
use App\Http\Controllers\Api\ProfileController;
use App\Http\Controllers\Api\PurchaseOrderController;
use App\Http\Controllers\Api\PurchaseReceptionController;
use App\Http\Controllers\Api\PurchaseReturnController;
use App\Http\Controllers\Api\PushNotificationController;
use App\Http\Controllers\Api\ProductImageController;
use App\Http\Controllers\Api\ProductVariantController;
use App\Http\Controllers\Api\ReceiptController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\ReviewController;
use App\Http\Controllers\Api\SettingController;
use App\Http\Controllers\Api\ShopController;
use App\Http\Controllers\Api\StockController;
use App\Http\Controllers\Api\SupplierController;
use App\Http\Controllers\Api\SupplierInvoiceController;
use App\Http\Controllers\Api\SupplierPaymentController;
use App\Http\Controllers\Api\SupplierPriceListController;
use App\Http\Controllers\Api\TransporterController;
use App\Http\Controllers\Api\WarehouseController;
use App\Http\Controllers\Api\WishlistController;
use App\Http\Controllers\Api\SupportTicketController;
use App\Http\Controllers\Api\RestoreController;
use App\Http\Controllers\Api\BulkController;
use Illuminate\Support\Facades\Route;

// Public API routes
Route::post('/register/customer', [AuthApiController::class, 'registerCustomer'])->middleware('throttle:register');
Route::post('/register/seller', [AuthApiController::class, 'registerSeller'])->middleware('throttle:register');
Route::post('/register/logistic', [AuthApiController::class, 'registerLogistic'])->middleware('throttle:register');
Route::post('/register/transporter', [AuthApiController::class, 'registerLogistic'])->middleware('throttle:register');
Route::post('/login', [AuthApiController::class, 'login'])->middleware('throttle:login');
Route::post('/auth/google', [AuthApiController::class, 'googleLogin'])->middleware('throttle:login');
Route::post('/auth/otp/verify', [AuthApiController::class, 'verifyOtp'])->middleware('throttle:otp');
Route::post('/auth/otp/resend', [AuthApiController::class, 'resendOtp'])->middleware('throttle:otp');
Route::post('/forgot-password', [AuthApiController::class, 'forgotPassword'])->middleware('throttle:login');
Route::post('/reset-password', [AuthApiController::class, 'resetPassword'])->middleware('throttle:login');

// Public location reference data (Tanzania regions -> districts -> wards -> streets)
Route::get('/locations/regions', [LocationController::class, 'regions']);
Route::get('/locations/districts', [LocationController::class, 'districts']);
Route::get('/locations/wards', [LocationController::class, 'wards']);
Route::get('/locations/streets', [LocationController::class, 'streets']);
Route::post('/locations/streets', [LocationController::class, 'learnStreet']);

// Public marketplace browsing (view without account; buying requires auth)
Route::get('/public/shops/search', [ShopController::class, 'searchShops']);
Route::get('/public/shops/code/{code}', [ShopController::class, 'byCode']);
Route::get('/public/shops/{business}', [ShopController::class, 'openShop']);
Route::get('/public/shops/{business}/products', [ShopController::class, 'shopProducts']);
Route::get('/public/shops/{business}/closure-notice', [ShopController::class, 'closureNotice']);
Route::get('/public/shops/{business}/order-template', [\App\Http\Controllers\Api\OrderImportController::class, 'template']);
Route::get('/public/products', [ShopController::class, 'publicProducts']);
Route::get('/public/shop/products/{product}', [ShopController::class, 'productDetail']);

// Protected API routes
Route::middleware('auth:sanctum')->group(function () {
    Route::post('/logout', [AuthApiController::class, 'logout']);
    Route::get('/user', [AuthApiController::class, 'user']);
    Route::get('/account-context', [AuthApiController::class, 'accountContext']);
    // One account, several roles: add one (become a seller / driver / customer) or switch.
    Route::post('/account/roles/{role}', [AuthApiController::class, 'addRole'])
        ->whereIn('role', ['customer', 'business_owner', 'transporter'])->middleware('throttle:20,1');
    Route::post('/account/switch-role', [AuthApiController::class, 'switchRole'])->middleware('throttle:30,1');

    // Profile
    Route::get('/profile', [ProfileController::class, 'show']);
    Route::put('/profile', [ProfileController::class, 'update']);
    Route::delete('/profile', [ProfileController::class, 'destroy']);
    Route::put('/profile/password', [ProfileController::class, 'changePassword']);
    Route::post('/profile/avatar', [ProfileController::class, 'uploadAvatar']);

    // Support tickets
    Route::post('/support-tickets', [SupportTicketController::class, 'store']);
    Route::get('/support-tickets', [SupportTicketController::class, 'index']);

    // Notifications
    Route::post('/notifications', [NotificationController::class, 'store']);
    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::get('/notifications/unread-count', [NotificationController::class, 'unreadCount']);
    Route::put('/notifications/read-all', [NotificationController::class, 'markAllRead']);
    Route::put('/notifications/{notification}/read', [NotificationController::class, 'markRead']);
    Route::delete('/notifications/{notification}', [NotificationController::class, 'destroy']);

    // Push Notifications
    Route::post('/push/subscribe', [PushNotificationController::class, 'subscribe']);
    Route::post('/push/unsubscribe', [PushNotificationController::class, 'unsubscribe']);
    Route::post('/push/test', [PushNotificationController::class, 'testPush']);

    // Business Owner - Businesses
    Route::middleware(['role:business_owner','subscription.readonly'])->prefix('owner')->group(function () {
        Route::get('/dashboard', [DashboardApiController::class, 'ownerDashboard']);

        // Business CRUD
        Route::get('/businesses', [BusinessController::class, 'index']);
        Route::post('/businesses', [BusinessController::class, 'store']);
        Route::get('/businesses/{business}', [BusinessController::class, 'show']);
        Route::put('/businesses/{business}', [BusinessController::class, 'update']);
        Route::delete('/businesses/{business}', [BusinessController::class, 'destroy']);
        Route::post('/businesses/{business}/switch', [BusinessController::class, 'switch'])->middleware([
            \Illuminate\Cookie\Middleware\EncryptCookies::class,
            \Illuminate\Cookie\Middleware\AddQueuedCookiesToResponse::class,
            \Illuminate\Session\Middleware\StartSession::class,
        ]);
        Route::get('/businesses/{business}/stats', [BusinessController::class, 'stats']);

        // Capital
        Route::get('/businesses/{business}/capitals', [BusinessController::class, 'getCapitals']);
        Route::post('/businesses/{business}/capitals', [BusinessController::class, 'addCapital']);

        // Products
        Route::get('/businesses/{business}/products/stats', [ProductController::class, 'productStats']);
        Route::get('/businesses/{business}/products/barcode/{code}', [\App\Http\Controllers\Api\ProductBulkController::class, 'byBarcode'])->where('code', '.+');
        Route::post('/businesses/{business}/products/bulk', [\App\Http\Controllers\Api\ProductBulkController::class, 'bulk']);
        Route::post('/businesses/{business}/products/import', [\App\Http\Controllers\Api\ProductBulkController::class, 'import']);
        Route::get('/businesses/{business}/products/import-template', [\App\Http\Controllers\Api\ProductBulkController::class, 'template']);
        Route::get('/businesses/{business}/products', [ProductController::class, 'index']);
        Route::post('/businesses/{business}/products', [ProductController::class, 'store']);
        Route::get('/products/{product}', [ProductController::class, 'show']);
        Route::put('/products/{product}', [ProductController::class, 'update']);
        Route::get('/products/{product}/units', [\App\Http\Controllers\Api\ProductUnitController::class, 'index']);
        Route::put('/products/{product}/units', [\App\Http\Controllers\Api\ProductUnitController::class, 'sync']);
        Route::delete('/products/{product}', [ProductController::class, 'destroy']);
        Route::post('/products/{product}/publish', [ProductController::class, 'publish']);
        Route::post('/products/{product}/toggle-publish', [ProductController::class, 'togglePublish']);
        Route::post('/products/{product}/stock', [ProductController::class, 'stock']);

        // Product Images
        Route::get('/products/{product}/images', [ProductImageController::class, 'index']);
        Route::post('/products/{product}/images', [ProductImageController::class, 'store']);
        Route::put('/products/{product}/images/reorder', [ProductImageController::class, 'reorder']);
        Route::delete('/products/{product}/images/{productImage}', [ProductImageController::class, 'destroy']);

        // Product Variants
        Route::get('/product-variants', [ProductVariantController::class, 'index']);
        Route::post('/product-variants', [ProductVariantController::class, 'store']);
        Route::get('/product-variants/{variant}', [ProductVariantController::class, 'show']);
        Route::put('/product-variants/{variant}', [ProductVariantController::class, 'update']);
        Route::delete('/product-variants/{variant}', [ProductVariantController::class, 'destroy']);

        // Categories
        Route::get('/businesses/{business}/categories', [CategoryController::class, 'index']);
        Route::post('/businesses/{business}/categories', [CategoryController::class, 'store']);
        Route::get('/categories/{category}', [CategoryController::class, 'show']);
        Route::put('/categories/{category}', [CategoryController::class, 'update']);
        Route::delete('/categories/{category}', [CategoryController::class, 'destroy']);
        Route::get('/businesses/{business}/categories/tree', [CategoryController::class, 'tree']);

        // Stock Management
        Route::get('/businesses/{business}/stock', [StockController::class, 'index']);
        Route::get('/businesses/{business}/stock/alerts', [StockController::class, 'alerts']);
        Route::get('/businesses/{business}/stock/movements', [StockController::class, 'movements']);
        Route::get('/businesses/{business}/stock/fast-moving', [StockController::class, 'fastMoving']);
        Route::post('/businesses/{business}/stock', [StockController::class, 'recordMovement']);
        Route::get('/products/{product}/movements', [StockController::class, 'productMovements']);

        // Inventory Management
        Route::get('/businesses/{business}/inventory/stock', [InventoryController::class, 'index']);
        Route::get('/businesses/{business}/inventory/summary', [InventoryController::class, 'summary']);
        Route::get('/businesses/{business}/inventory/alerts', [InventoryController::class, 'alerts']);
        Route::get('/businesses/{business}/inventory/movements', [InventoryController::class, 'movements']);
        Route::post('/businesses/{business}/inventory/movements', [InventoryController::class, 'storeMovement']);
        Route::get('/businesses/{business}/inventory/batches', [InventoryController::class, 'batches']);
        Route::post('/businesses/{business}/inventory/batches', [InventoryController::class, 'storeBatch']);
        Route::get('/businesses/{business}/inventory/stock-counts', [InventoryController::class, 'stockCounts']);
        Route::post('/businesses/{business}/inventory/stock-counts', [InventoryController::class, 'storeStockCount']);
        Route::get('/businesses/{business}/inventory/stock-counts/{stockCount}', [InventoryController::class, 'showStockCount']);
        Route::put('/businesses/{business}/inventory/stock-counts/{stockCount}/items', [InventoryController::class, 'updateStockCountItems']);
        Route::post('/businesses/{business}/inventory/stock-counts/{stockCount}/approve', [InventoryController::class, 'approveStockCount']);

        // Expenses
        Route::get('/businesses/{business}/expenses', [ExpenseController::class, 'index']);
        Route::post('/businesses/{business}/expenses', [ExpenseController::class, 'store']);
        Route::get('/businesses/{business}/expenses/summary', [ExpenseController::class, 'summary']);
        Route::get('/expenses/{expense}', [ExpenseController::class, 'show']);
        Route::put('/expenses/{expense}', [ExpenseController::class, 'update']);
        Route::delete('/expenses/{expense}', [ExpenseController::class, 'destroy']);

        // Reports
        Route::get('/businesses/{business}/reports/sales', [ReportController::class, 'salesReport']);
        Route::get('/businesses/{business}/reports/profit', [ReportController::class, 'profitReport']);
        Route::get('/businesses/{business}/reports/kpis', [ReportController::class, 'kpis']);
        Route::get('/businesses/{business}/reports/pdf', [ReportController::class, 'reportPdf']);
        Route::get('/businesses/{business}/reports/expenses', [ReportController::class, 'expenseReport']);
        Route::get('/businesses/{business}/reports/inventory', [ReportController::class, 'inventoryReport']);
        Route::get('/businesses/{business}/reports/customers', [ReportController::class, 'customerReport']);
        Route::get('/businesses/{business}/reports/loans', [ReportController::class, 'loanReport']);
        Route::get('/businesses/{business}/reports/deliveries', [ReportController::class, 'deliveryReport']);

        // Customers
        Route::get('/businesses/{business}/customers', [CustomerController::class, 'index']);
        Route::post('/businesses/{business}/customers', [CustomerController::class, 'store']);
        Route::get('/businesses/{business}/customers/stats', [CustomerController::class, 'stats']);
        Route::get('/businesses/{business}/customers/{customer}', [CustomerController::class, 'show']);
        Route::put('/businesses/{business}/customers/{customer}', [CustomerController::class, 'update']);
        Route::delete('/businesses/{business}/customers/{customer}', [CustomerController::class, 'destroy']);

        // Employees
        Route::get('/businesses/{business}/employees', [EmployeeController::class, 'index']);
        Route::post('/businesses/{business}/employees', [EmployeeController::class, 'store']);
        Route::get('/employees/roles', [EmployeeController::class, 'roles']);
        Route::get('/businesses/{business}/employees/{employee}', [EmployeeController::class, 'show']);
        Route::put('/businesses/{business}/employees/{employee}', [EmployeeController::class, 'update']);
        Route::delete('/businesses/{business}/employees/{employee}', [EmployeeController::class, 'destroy']);

        // Loans
        Route::get('/businesses/{business}/loans', [LoanController::class, 'index']);
        Route::post('/businesses/{business}/loans', [LoanController::class, 'store']);
        Route::get('/businesses/{business}/loans/summary', [LoanController::class, 'summary']);
        Route::post('/businesses/{business}/loans/calculator', [LoanController::class, 'calculator']);
        Route::get('/businesses/{business}/loans/{loan}', [LoanController::class, 'show']);
        Route::put('/businesses/{business}/loans/{loan}', [LoanController::class, 'update']);
        Route::post('/businesses/{business}/loans/{loan}/pay', [LoanController::class, 'pay']);
        Route::get('/businesses/{business}/loans/{loan}/schedule', [LoanController::class, 'schedule']);
        Route::post('/businesses/{business}/loans/{loan}/approve', [LoanController::class, 'approve']);

        // Credit Sales (Kopesha)
        Route::get('/businesses/{business}/credit-sales', [CreditSaleController::class, 'index']);
        Route::post('/businesses/{business}/credit-sales', [CreditSaleController::class, 'store']);
        Route::get('/businesses/{business}/credit-sales/{creditSale}', [CreditSaleController::class, 'show']);
        Route::put('/businesses/{business}/credit-sales/{creditSale}', [CreditSaleController::class, 'update']);
        Route::delete('/businesses/{business}/credit-sales/{creditSale}', [CreditSaleController::class, 'destroy']);
        Route::post('/businesses/{business}/credit-sales/{creditSale}/pay', [CreditSaleController::class, 'pay']);
        Route::post('/businesses/{business}/credit-sales/overdue', [CreditSaleController::class, 'markOverdue']);

        // Import Goods
        Route::get('/businesses/{business}/imports', [ImportGoodController::class, 'index']);
        Route::get('/businesses/{business}/imports/suggestions', [ImportGoodController::class, 'suggestions']);
        Route::post('/businesses/{business}/imports', [ImportGoodController::class, 'store']);
        Route::get('/businesses/{business}/imports/{importGood}', [ImportGoodController::class, 'show']);
        Route::put('/businesses/{business}/imports/{importGood}', [ImportGoodController::class, 'update']);
        Route::delete('/businesses/{business}/imports/{importGood}', [ImportGoodController::class, 'destroy']);
        Route::put('/businesses/{business}/imports/{importGood}/status', [ImportGoodController::class, 'updateStatus']);

        // Investments & Savings
        Route::get('/businesses/{business}/investments', [InvestmentController::class, 'index']);
        Route::post('/businesses/{business}/investments', [InvestmentController::class, 'store']);
        Route::post('/businesses/{business}/investments/allocate', [InvestmentController::class, 'allocate']);
        Route::delete('/businesses/{business}/investments/{investment}', [InvestmentController::class, 'destroy']);

        Route::get('/businesses/{business}/projects', [BusinessProjectController::class, 'index']);
        Route::post('/businesses/{business}/projects', [BusinessProjectController::class, 'store']);
        Route::post('/businesses/{business}/projects/estimate', [BusinessProjectController::class, 'estimate']);
        Route::get('/businesses/{business}/projects/{project}', [BusinessProjectController::class, 'show']);
        Route::put('/businesses/{business}/projects/{project}', [BusinessProjectController::class, 'update']);
        Route::delete('/businesses/{business}/projects/{project}', [BusinessProjectController::class, 'destroy']);

        // Deliveries - Business Owner
        Route::get('/businesses/{business}/transporters', [DeliveryController::class, 'transporters']);
        Route::get('/businesses/{business}/deliveries', [DeliveryController::class, 'index']);
        Route::post('/businesses/{business}/deliveries', [DeliveryController::class, 'store']);
        Route::get('/businesses/{business}/deliveries/{delivery}', [DeliveryController::class, 'show']);
        Route::put('/businesses/{business}/deliveries/{delivery}', [DeliveryController::class, 'update']);
        Route::post('/businesses/{business}/deliveries/{delivery}/status', [DeliveryController::class, 'status']);
        Route::post('/businesses/{business}/deliveries/{delivery}/assign', [DeliveryController::class, 'assignTransporter']);
        Route::post('/businesses/{business}/deliveries/{delivery}/negotiation', [DeliveryController::class, 'respondToNegotiation']);
        // Du4Me (D-13..D-15)
        Route::get('/du4me', [Du4meController::class, 'ownerIndex']);
        Route::post('/du4me/{du4me}/status', [Du4meController::class, 'updateStatus']);

        // Business Settings
        Route::get('/businesses/{business}/settings', [SettingController::class, 'getSettings']);
        Route::put('/businesses/{business}/settings', [SettingController::class, 'updateSettings']);
    });

    // Mobile app alias routes
    Route::get('/dashboard/owner', [DashboardApiController::class, 'ownerDashboard'])->middleware('role:business_owner');
    Route::get('/business/profile', [BusinessController::class, 'profile']);
    Route::get('/business/stats', [BusinessController::class, 'stats']);
    Route::get('/reports/sales', [ReportController::class, 'sales']);
    Route::get('/reports/profit', [ReportController::class, 'profit']);

    // Admin
    Route::middleware('role:admin')->prefix('admin')->group(function () {
        Route::get('/delivery-rates', [DeliveryRequestController::class, 'adminRates']);
        Route::put('/delivery-rates/{rate}', [DeliveryRequestController::class, 'adminUpdateRate']);
        Route::get('/dashboard', [DashboardApiController::class, 'adminDashboard']);
        Route::get('/businesses', [AdminController::class, 'allBusinesses']);
        Route::get('/businesses/{business}', [AdminController::class, 'showBusiness']);
        Route::post('/businesses', [AdminController::class, 'storeBusiness']);
        Route::put('/businesses/{business}', [AdminController::class, 'updateBusiness']);
        Route::delete('/businesses/{business}', [AdminController::class, 'deleteBusiness']);
        Route::post('/businesses/{business}/verify', [AdminController::class, 'verifyShop']);
        Route::post('/businesses/{business}/approve', [AdminController::class, 'approveShop']);
        Route::post('/businesses/{business}/suspend', [AdminController::class, 'suspendShop']);
        Route::post('/businesses/{business}/reactivate', [AdminController::class, 'reactivateShop']);
        Route::post('/businesses/{business}/close', [AdminController::class, 'closeShop']);
        Route::get('/users', [AdminController::class, 'allUsers']);
        Route::get('/users/{user}', [AdminController::class, 'showUser']);
        Route::post('/users', [AdminController::class, 'storeUser']);
        Route::put('/users/{user}', [AdminController::class, 'updateUser']);
        Route::delete('/users/{user}', [AdminController::class, 'deleteUser']);
        Route::get('/orders', [AdminController::class, 'allOrders']);
        Route::get('/orders/{order}', [AdminController::class, 'showOrder']);
        Route::put('/orders/{order}', [AdminController::class, 'updateOrder']);
        Route::delete('/orders/{order}', [AdminController::class, 'deleteOrder']);
        Route::get('/subscriptions', [AdminController::class, 'subscriptions']);
        Route::get('/subscriptions/{subscription}', [AdminController::class, 'showSubscription']);
        Route::post('/subscriptions', [AdminController::class, 'createSubscription']);
        Route::put('/subscriptions/{subscription}', [AdminController::class, 'updateSubscription']);
        Route::delete('/subscriptions/{subscription}', [AdminController::class, 'deleteSubscription']);
        Route::get('/announcements', [AdminController::class, 'announcements']);
        Route::get('/announcements/{announcement}', [AdminController::class, 'showAnnouncement']);
        Route::post('/announcements', [AdminController::class, 'createAnnouncement']);
        Route::put('/announcements/{announcement}', [AdminController::class, 'updateAnnouncement']);
        Route::delete('/announcements/{announcement}', [AdminController::class, 'deleteAnnouncement']);
        Route::get('/reports', [AdminController::class, 'reports']);
        Route::get('/reports/profitability', [AdminController::class, 'profitability']);
        Route::get('/finance', [AdminController::class, 'finance']);
        Route::get('/deliveries', [AdminController::class, 'deliveries']);
        Route::get('/coupons', [AdminController::class, 'allCoupons']);
        Route::get('/settings', [AdminController::class, 'getSettings']);
        Route::put('/settings', [AdminController::class, 'updateSettings']);
    });

    Route::get('/admin/stats', [DashboardApiController::class, 'adminDashboard'])->middleware('role:admin');

    // ==================== FINANCE MODULE (Business Owner + Admin) ====================
    Route::middleware('role:business_owner,admin')->prefix('owner/finance')->group(function () {
        // Chart of Accounts
        Route::get('/accounts', [FinanceAccountController::class, 'index']);
        Route::post('/accounts', [FinanceAccountController::class, 'store']);
        Route::get('/accounts/{account}', [FinanceAccountController::class, 'show']);
        Route::put('/accounts/{account}', [FinanceAccountController::class, 'update']);
        Route::delete('/accounts/{account}', [FinanceAccountController::class, 'destroy']);

        // Journal Entries
        Route::get('/journal', [FinanceJournalController::class, 'index']);
        Route::post('/journal', [FinanceJournalController::class, 'store']);
        Route::get('/journal/{journalEntry}', [FinanceJournalController::class, 'show']);
        Route::delete('/journal/{journalEntry}', [FinanceJournalController::class, 'destroy']);

        // Invoices (Accounts Receivable)
        Route::get('/invoices', [FinanceInvoiceController::class, 'index']);
        Route::post('/invoices', [FinanceInvoiceController::class, 'store']);
        Route::get('/invoices/{invoice}', [FinanceInvoiceController::class, 'show']);
        Route::put('/invoices/{invoice}', [FinanceInvoiceController::class, 'update']);
        Route::post('/invoices/{invoice}/pay', [FinanceInvoiceController::class, 'recordPayment']);
        Route::delete('/invoices/{invoice}', [FinanceInvoiceController::class, 'destroy']);
        Route::get('/invoices/{invoice}/pdf', [FinanceInvoiceController::class, 'generatePdf']);
        Route::get('/invoices/{invoice}/print', [FinanceInvoiceController::class, 'printInvoice']);

        // Bills (Accounts Payable)
        Route::get('/bills', [FinanceBillController::class, 'index']);
        Route::post('/bills', [FinanceBillController::class, 'store']);
        Route::get('/bills/{bill}', [FinanceBillController::class, 'show']);
        Route::put('/bills/{bill}', [FinanceBillController::class, 'update']);
        Route::post('/bills/{bill}/pay', [FinanceBillController::class, 'recordPayment']);
        Route::delete('/bills/{bill}', [FinanceBillController::class, 'destroy']);

        // Bank Accounts
        Route::get('/bank-accounts', [FinanceBankController::class, 'index']);
        Route::post('/bank-accounts', [FinanceBankController::class, 'store']);
        Route::get('/bank-accounts/{bankAccount}', [FinanceBankController::class, 'show']);
        Route::get('/bank-accounts/{bankAccount}/transactions', [FinanceBankController::class, 'transactions']);
        Route::post('/bank-accounts/{bankAccount}/transactions', [FinanceBankController::class, 'addTransaction']);
        Route::delete('/bank-accounts/{bankAccount}', [FinanceBankController::class, 'destroy']);

        // Bank Reconciliation
        Route::get('/bank-reconciliations', [BankReconciliationController::class, 'index']);
        Route::post('/bank-reconciliations', [BankReconciliationController::class, 'store']);
        Route::get('/bank-reconciliations/{bankReconciliation}', [BankReconciliationController::class, 'show']);
        Route::post('/bank-reconciliations/{bankReconciliation}/reconcile', [BankReconciliationController::class, 'reconcile']);
        Route::delete('/bank-reconciliations/{bankReconciliation}', [BankReconciliationController::class, 'destroy']);

        // Financial Reports
        Route::get('/reports/profit-loss', [FinanceReportController::class, 'profitLoss']);
        Route::get('/reports/balance-sheet', [FinanceReportController::class, 'balanceSheet']);
        Route::get('/reports/cash-flow', [FinanceReportController::class, 'cashFlow']);
        Route::get('/reports/trial-balance', [FinanceReportController::class, 'trialBalance']);
        Route::get('/reports/aged-receivables', [FinanceReportController::class, 'agedReceivables']);
        Route::get('/reports/aged-payables', [FinanceReportController::class, 'agedPayables']);
        Route::get('/reports/budget-vs-actual', [FinanceReportController::class, 'budgetVsActual']);

        // Budgets
        Route::get('/budgets', [FinanceBudgetController::class, 'index']);
        Route::post('/budgets', [FinanceBudgetController::class, 'store']);
        Route::put('/budgets/{budget}', [FinanceBudgetController::class, 'update']);
        Route::delete('/budgets/{budget}', [FinanceBudgetController::class, 'destroy']);

        // Tax Rates
        Route::get('/tax-rates', [FinanceTaxController::class, 'index']);
        Route::post('/tax-rates', [FinanceTaxController::class, 'store']);
        Route::put('/tax-rates/{taxRate}', [FinanceTaxController::class, 'update']);
        Route::delete('/tax-rates/{taxRate}', [FinanceTaxController::class, 'destroy']);

        // General Ledger
        Route::get('/ledger', [GeneralLedgerController::class, 'index']);
        Route::get('/ledger/summary', [GeneralLedgerController::class, 'summary']);
        Route::get('/ledger/account/{account}', [GeneralLedgerController::class, 'accountLedger']);

        // Cost Centers
        Route::get('/cost-centers', [CostCenterController::class, 'index']);
        Route::post('/cost-centers', [CostCenterController::class, 'store']);
        Route::get('/cost-centers/{costCenter}', [CostCenterController::class, 'show']);
        Route::put('/cost-centers/{costCenter}', [CostCenterController::class, 'update']);
        Route::delete('/cost-centers/{costCenter}', [CostCenterController::class, 'destroy']);

        // Fixed Assets
        Route::get('/fixed-assets', [FixedAssetController::class, 'index']);
        Route::post('/fixed-assets', [FixedAssetController::class, 'store']);
        Route::get('/fixed-assets/summary', [FixedAssetController::class, 'summary']);
        Route::get('/fixed-assets/{fixedAsset}', [FixedAssetController::class, 'show']);
        Route::put('/fixed-assets/{fixedAsset}', [FixedAssetController::class, 'update']);
        Route::post('/fixed-assets/{fixedAsset}/depreciate', [FixedAssetController::class, 'depreciate']);
        Route::post('/fixed-assets/{fixedAsset}/dispose', [FixedAssetController::class, 'dispose']);
        Route::delete('/fixed-assets/{fixedAsset}', [FixedAssetController::class, 'destroy']);

        // Currencies & Exchange Rates
        Route::get('/currencies', [CurrencyController::class, 'index']);
        Route::post('/currencies', [CurrencyController::class, 'store']);
        Route::get('/exchange-rates', [CurrencyController::class, 'exchangeRates']);
        Route::post('/exchange-rates', [CurrencyController::class, 'storeExchangeRate']);
        Route::post('/convert', [CurrencyController::class, 'convert']);

        // Fiscal Periods
        Route::get('/fiscal-periods', [FiscalPeriodController::class, 'index']);
        Route::post('/fiscal-periods', [FiscalPeriodController::class, 'store']);
        Route::get('/fiscal-periods/{fiscalPeriod}', [FiscalPeriodController::class, 'show']);
        Route::put('/fiscal-periods/{fiscalPeriod}', [FiscalPeriodController::class, 'update']);
        Route::post('/fiscal-periods/{fiscalPeriod}/close', [FiscalPeriodController::class, 'close']);
        Route::delete('/fiscal-periods/{fiscalPeriod}', [FiscalPeriodController::class, 'destroy']);

        // Fiscal Years
        Route::get('/fiscal-years', [FiscalYearController::class, 'index']);
        Route::post('/fiscal-years', [FiscalYearController::class, 'store']);
        Route::get('/fiscal-years/{fiscalYear}', [FiscalYearController::class, 'show']);
        Route::put('/fiscal-years/{fiscalYear}', [FiscalYearController::class, 'update']);
        Route::delete('/fiscal-years/{fiscalYear}', [FiscalYearController::class, 'destroy']);
        Route::post('/fiscal-years/{fiscalYear}/close', [FiscalYearController::class, 'close']);
    });

    // ==================== SOFT-DELETE RESTORE (Business Owner + Admin) ====================
    Route::middleware('role:business_owner,admin')->group(function () {
        Route::get('/{model}/trashed', [RestoreController::class, 'trashed']);
        Route::post('/{model}/{id}/restore', [RestoreController::class, 'restore']);
        Route::delete('/{model}/{id}/force-delete', [RestoreController::class, 'forceDelete']);
    });

    // ==================== BULK OPERATIONS (Business Owner + Admin) ====================
    Route::middleware('role:business_owner,admin')->group(function () {
        Route::post('/products/bulk-update-prices', [BulkController::class, 'updateProductPrices']);
        Route::post('/orders/bulk-update-status', [BulkController::class, 'updateOrderStatus']);
        Route::post('/expenses/bulk-delete', [BulkController::class, 'deleteExpenses']);
    });

    // ==================== PURCHASE MODULE (Business Owner + Admin) ====================
    Route::middleware('role:business_owner,admin')->prefix('owner/purchases')->group(function () {
        // Suppliers
        Route::get('/suppliers', [SupplierController::class, 'index']);
        Route::post('/suppliers', [SupplierController::class, 'store']);
        Route::get('/suppliers/summary', [SupplierController::class, 'summary']);
        Route::get('/suppliers/{supplier}', [SupplierController::class, 'show']);
        Route::put('/suppliers/{supplier}', [SupplierController::class, 'update']);
        Route::delete('/suppliers/{supplier}', [SupplierController::class, 'destroy']);

        // Purchase Orders
        Route::get('/orders', [PurchaseOrderController::class, 'index']);
        Route::post('/orders', [PurchaseOrderController::class, 'store']);
        Route::get('/orders/summary', [PurchaseOrderController::class, 'summary']);
        Route::get('/orders/{purchaseOrder}', [PurchaseOrderController::class, 'show']);
        Route::put('/orders/{purchaseOrder}', [PurchaseOrderController::class, 'update']);
        Route::delete('/orders/{purchaseOrder}', [PurchaseOrderController::class, 'destroy']);
        Route::post('/orders/{purchaseOrder}/approve', [PurchaseOrderController::class, 'approve']);
        Route::post('/orders/{purchaseOrder}/confirm', [PurchaseOrderController::class, 'confirm']);
        Route::post('/orders/{purchaseOrder}/cancel', [PurchaseOrderController::class, 'cancel']);

        // Goods Received Notes (GRN)
        Route::get('/receptions', [PurchaseReceptionController::class, 'index']);
        Route::get('/receptions/summary', [PurchaseReceptionController::class, 'summary']);
        Route::post('/receptions', [PurchaseReceptionController::class, 'store']);
        Route::get('/receptions/{purchaseReception}', [PurchaseReceptionController::class, 'show']);
        Route::post('/receptions/{purchaseReception}/confirm', [PurchaseReceptionController::class, 'confirm']);
        Route::delete('/receptions/{purchaseReception}', [PurchaseReceptionController::class, 'destroy']);

        // Supplier Invoices
        Route::get('/invoices', [SupplierInvoiceController::class, 'index']);
        Route::post('/invoices', [SupplierInvoiceController::class, 'store']);
        Route::get('/invoices/aging', [SupplierInvoiceController::class, 'aging']);
        Route::get('/invoices/next-number', [SupplierInvoiceController::class, 'nextInvoiceNumber']);
        Route::get('/invoices/{supplierInvoice}', [SupplierInvoiceController::class, 'show']);
        Route::put('/invoices/{supplierInvoice}', [SupplierInvoiceController::class, 'update']);
        Route::post('/invoices/{supplierInvoice}/validate', [SupplierInvoiceController::class, 'validate_']);
        Route::delete('/invoices/{supplierInvoice}', [SupplierInvoiceController::class, 'destroy']);

        // Supplier Payments
        Route::get('/payments', [SupplierPaymentController::class, 'index']);
        Route::post('/payments', [SupplierPaymentController::class, 'store']);
        Route::get('/payments/summary', [SupplierPaymentController::class, 'summary']);
        Route::get('/payments/{supplierPayment}', [SupplierPaymentController::class, 'show']);
        Route::post('/payments/{supplierPayment}/confirm', [SupplierPaymentController::class, 'confirm']);
        Route::post('/payments/{supplierPayment}/cancel', [SupplierPaymentController::class, 'cancel']);
        Route::delete('/payments/{supplierPayment}', [SupplierPaymentController::class, 'destroy']);

        // Purchase Returns
        Route::get('/returns', [PurchaseReturnController::class, 'index']);
        Route::post('/returns', [PurchaseReturnController::class, 'store']);
        Route::get('/returns/summary', [PurchaseReturnController::class, 'summary']);
        Route::get('/returns/{purchaseReturn}', [PurchaseReturnController::class, 'show']);
        Route::post('/returns/{purchaseReturn}/approve', [PurchaseReturnController::class, 'approve']);
        Route::post('/returns/{purchaseReturn}/reject', [PurchaseReturnController::class, 'reject']);
        Route::delete('/returns/{purchaseReturn}', [PurchaseReturnController::class, 'destroy']);

        // Supplier Price Lists
        Route::get('/price-lists', [SupplierPriceListController::class, 'index']);
        Route::post('/price-lists', [SupplierPriceListController::class, 'store']);
        Route::get('/price-lists/{supplierPriceList}', [SupplierPriceListController::class, 'show']);
        Route::put('/price-lists/{supplierPriceList}', [SupplierPriceListController::class, 'update']);
        Route::delete('/price-lists/{supplierPriceList}', [SupplierPriceListController::class, 'destroy']);
    });

    // ==================== HR MODULE (Business Owner + Admin) ====================
    Route::middleware('role:business_owner,admin')->prefix('owner/hr')->group(function () {
        // Departments
        Route::get('/departments', [HrDepartmentController::class, 'index']);
        Route::post('/departments', [HrDepartmentController::class, 'store']);
        Route::put('/departments/{hrDepartment}', [HrDepartmentController::class, 'update']);
        Route::delete('/departments/{hrDepartment}', [HrDepartmentController::class, 'destroy']);

        // Employees
        Route::get('/employees', [HrEmployeeController::class, 'index']);
        Route::post('/employees', [HrEmployeeController::class, 'store']);
        Route::get('/employees/summary', [HrEmployeeController::class, 'summary']);
        Route::get('/employees/{employee}', [HrEmployeeController::class, 'show']);
        Route::put('/employees/{employee}', [HrEmployeeController::class, 'update']);
        Route::delete('/employees/{employee}', [HrEmployeeController::class, 'destroy']);

        // Attendance
        Route::get('/attendance', [HrAttendanceController::class, 'index']);
        Route::post('/attendance', [HrAttendanceController::class, 'store']);
        Route::post('/attendance/clock-in', [HrAttendanceController::class, 'clockIn']);
        Route::post('/attendance/{attendance}/clock-out', [HrAttendanceController::class, 'clockOut']);
        Route::delete('/attendance/{attendance}', [HrAttendanceController::class, 'destroy']);

        // Leave Management
        Route::get('/leave-types', [HrLeaveController::class, 'types']);
        Route::post('/leave-types', [HrLeaveController::class, 'storeType']);
        Route::put('/leave-types/{leaveType}', [HrLeaveController::class, 'updateType']);
        Route::delete('/leave-types/{leaveType}', [HrLeaveController::class, 'destroyType']);
        Route::get('/leave-requests', [HrLeaveController::class, 'requests']);
        Route::post('/leave-requests', [HrLeaveController::class, 'storeRequest']);
        Route::post('/leave-requests/{leaveRequest}/approve', [HrLeaveController::class, 'approve']);
        Route::post('/leave-requests/{leaveRequest}/reject', [HrLeaveController::class, 'reject']);
        Route::delete('/leave-requests/{leaveRequest}', [HrLeaveController::class, 'destroy']);

        // Payroll
        Route::get('/payrolls', [HrPayrollController::class, 'index']);
        Route::post('/payrolls/generate', [HrPayrollController::class, 'generate']);
        Route::get('/payrolls/{payroll}', [HrPayrollController::class, 'show']);
        Route::post('/payrolls/{payroll}/process', [HrPayrollController::class, 'process']);
        Route::post('/payrolls/{payroll}/pay', [HrPayrollController::class, 'pay']);
        Route::put('/payrolls/items/{item}', [HrPayrollController::class, 'updateItem']);
        Route::get('/payrolls/items/{item}/pdf', [HrPayrollController::class, 'payslipPdf']);
        Route::delete('/payrolls/{payroll}', [HrPayrollController::class, 'destroy']);

        // Performance Reviews
        Route::get('/performance', [HrPerformanceController::class, 'index']);
        Route::post('/performance', [HrPerformanceController::class, 'store']);
        Route::get('/performance/{performanceReview}', [HrPerformanceController::class, 'show']);
        Route::put('/performance/{performanceReview}', [HrPerformanceController::class, 'update']);
        Route::delete('/performance/{performanceReview}', [HrPerformanceController::class, 'destroy']);

        // Training
        Route::get('/training', [HrTrainingController::class, 'index']);
        Route::post('/training', [HrTrainingController::class, 'store']);
        Route::get('/training/{trainingProgram}', [HrTrainingController::class, 'show']);
        Route::put('/training/{trainingProgram}', [HrTrainingController::class, 'update']);
        Route::post('/training/{trainingProgram}/enroll', [HrTrainingController::class, 'enroll']);
        Route::delete('/training/{trainingProgram}', [HrTrainingController::class, 'destroy']);

        // Recruitment
        Route::get('/jobs', [HrRecruitmentController::class, 'index']);
        Route::post('/jobs', [HrRecruitmentController::class, 'store']);
        Route::get('/jobs/{jobPosting}', [HrRecruitmentController::class, 'show']);
        Route::put('/jobs/{jobPosting}', [HrRecruitmentController::class, 'update']);
        Route::get('/jobs/{jobPosting}/applications', [HrRecruitmentController::class, 'applications']);
        Route::post('/jobs/{jobPosting}/applications', [HrRecruitmentController::class, 'storeApplication']);
        Route::put('/applications/{jobApplication}', [HrRecruitmentController::class, 'updateApplication']);
        Route::delete('/jobs/{jobPosting}', [HrRecruitmentController::class, 'destroy']);

        // Benefits
        Route::get('/benefits', [HrBenefitController::class, 'index']);
        Route::post('/benefits', [HrBenefitController::class, 'store']);
        Route::put('/benefits/{benefit}', [HrBenefitController::class, 'update']);
        Route::post('/benefits/{benefit}/assign', [HrBenefitController::class, 'assign']);
        Route::delete('/benefits/assignments/{employeeBenefit}', [HrBenefitController::class, 'unassign']);
        Route::delete('/benefits/{benefit}', [HrBenefitController::class, 'destroy']);
    });

    // ── CRM ────────────────────────────────────────────
    Route::middleware('role:business_owner,admin')->prefix('owner/crm')->group(function () {
        Route::get('/summary', [CrmController::class, 'summary']);
        Route::get('/leads', [CrmController::class, 'leads']);
        Route::post('/leads', [CrmController::class, 'storeLead']);
        Route::put('/leads/{lead}', [CrmController::class, 'updateLead']);
        Route::delete('/leads/{lead}', [CrmController::class, 'destroyLead']);
        Route::get('/deals', [CrmController::class, 'deals']);
        Route::post('/deals', [CrmController::class, 'storeDeal']);
        Route::put('/deals/{deal}', [CrmController::class, 'updateDeal']);
        Route::delete('/deals/{deal}', [CrmController::class, 'destroyDeal']);
        Route::get('/activities', [CrmController::class, 'activities']);
        Route::post('/activities', [CrmController::class, 'storeActivity']);
        Route::post('/activities/{activity}/complete', [CrmController::class, 'completeActivity']);
        Route::delete('/activities/{activity}', [CrmController::class, 'destroyActivity']);
        Route::get('/campaigns', [CrmController::class, 'campaigns']);
        Route::post('/campaigns', [CrmController::class, 'storeCampaign']);
        Route::put('/campaigns/{campaign}', [CrmController::class, 'updateCampaign']);
        Route::delete('/campaigns/{campaign}', [CrmController::class, 'destroyCampaign']);
    });

    // ── Manufacturing ──────────────────────────────────
    Route::middleware('role:business_owner,admin')->prefix('owner/manufacturing')->group(function () {
        Route::get('/summary', [ManufacturingController::class, 'summary']);
        Route::get('/boms', [ManufacturingController::class, 'boms']);
        Route::post('/boms', [ManufacturingController::class, 'storeBom']);
        Route::get('/boms/{bom}', [ManufacturingController::class, 'showBom']);
        Route::put('/boms/{bom}', [ManufacturingController::class, 'updateBom']);
        Route::delete('/boms/{bom}', [ManufacturingController::class, 'destroyBom']);
        Route::get('/work-orders', [ManufacturingController::class, 'workOrders']);
        Route::post('/work-orders', [ManufacturingController::class, 'storeWorkOrder']);
        Route::get('/work-orders/{workOrder}', [ManufacturingController::class, 'showWorkOrder']);
        Route::put('/work-orders/{workOrder}', [ManufacturingController::class, 'updateWorkOrder']);
        Route::delete('/work-orders/{workOrder}', [ManufacturingController::class, 'destroyWorkOrder']);
    });

    // ── Warehouse Management ───────────────────────────
    Route::middleware('role:business_owner,admin')->prefix('owner/warehouses')->group(function () {
        Route::get('/summary', [WarehouseController::class, 'summary']);
        Route::get('/', [WarehouseController::class, 'warehouses']);
        Route::post('/', [WarehouseController::class, 'storeWarehouse']);
        Route::get('/{warehouse}', [WarehouseController::class, 'showWarehouse']);
        Route::put('/{warehouse}', [WarehouseController::class, 'updateWarehouse']);
        Route::delete('/{warehouse}', [WarehouseController::class, 'destroyWarehouse']);
        Route::post('/{warehouse}/zones', [WarehouseController::class, 'storeZone']);
        Route::put('/zones/{zone}', [WarehouseController::class, 'updateZone']);
        Route::delete('/zones/{zone}', [WarehouseController::class, 'destroyZone']);
        Route::post('/zones/{zone}/bins', [WarehouseController::class, 'storeBinLocation']);
        Route::delete('/bins/{bin}', [WarehouseController::class, 'destroyBinLocation']);
        Route::get('/transfers/list', [WarehouseController::class, 'transfers']);
        Route::post('/transfers', [WarehouseController::class, 'storeTransfer']);
        Route::put('/transfers/{transfer}', [WarehouseController::class, 'updateTransfer']);
        Route::post('/transfers/{transfer}/confirm', [WarehouseController::class, 'confirmTransfer']);
        Route::post('/transfers/{transfer}/cancel', [WarehouseController::class, 'cancelTransfer']);
        Route::delete('/transfers/{transfer}', [WarehouseController::class, 'destroyTransfer']);
    });

    // Employee
    Route::middleware('role:employee')->prefix('employee')->group(function () {
        Route::get('/dashboard', [DashboardApiController::class, 'employeeDashboard']);
        Route::get('/inventory', [EmployeeDataController::class, 'inventory']);
        Route::get('/customers', [EmployeeDataController::class, 'customers']);
        Route::get('/deliveries', [EmployeeDataController::class, 'deliveries']);
        Route::get('/expenses', [EmployeeDataController::class, 'expenses']);
        Route::post('/expenses', [EmployeeDataController::class, 'storeExpense'])->middleware('permission:manage_expenses');
        Route::get('/attendance', [HrAttendanceController::class, 'employeeIndex']);
        Route::post('/attendance', [HrAttendanceController::class, 'employeeStore']);
        Route::get('/orders', [OrderController::class, 'employeeOrders']);
    });

    // Attendance alias for mobile app
    Route::get('/hr/attendance', [HrAttendanceController::class, 'index'])
        ->middleware('role:business_owner,admin');
    Route::post('/hr/attendance', [HrAttendanceController::class, 'store'])
        ->middleware('role:business_owner,admin');

    // Shop products listing
    Route::get('/shop/products', [ShopController::class, 'products']);

    // Customer
    Route::middleware('role:customer')->prefix('customer')->group(function () {
        Route::get('/dashboard', [DashboardApiController::class, 'customerDashboard']);
        Route::get('/orders', [OrderController::class, 'myOrders']);
        Route::get('/orders/{order}', [OrderController::class, 'show']);
        Route::post('/orders/{order}/cancel', [OrderController::class, 'cancelOrder']);
        Route::get('/orders/{order}/reorder', [OrderController::class, 'reorder'])->middleware([
            \Illuminate\Cookie\Middleware\EncryptCookies::class,
            \Illuminate\Cookie\Middleware\AddQueuedCookiesToResponse::class,
            \Illuminate\Session\Middleware\StartSession::class,
        ]);
        Route::get('/deliveries', [DeliveryController::class, 'customerDeliveries']);
        Route::get('/deliveries/{delivery}', [DeliveryController::class, 'show']);
        Route::get('/wishlist', [WishlistController::class, 'index']);
    });

    Route::get('/orders/my', [OrderController::class, 'myOrders']);

    // Transporter
    Route::middleware('role:transporter')->prefix('transporter')->group(function () {
        Route::get('/dashboard', [DashboardApiController::class, 'transporterDashboard']);
        Route::post('/location', [TransporterController::class, 'updateLocation']);
        Route::put('/availability', [TransporterController::class, 'setAvailability']);
        Route::get('/deliveries', [TransporterController::class, 'myDeliveries']);
        Route::get('/deliveries/available', [DeliveryController::class, 'available']);
        Route::get('/deliveries/offers', [DeliveryController::class, 'offers']);
        Route::get('/deliveries/{delivery}', [DeliveryController::class, 'show']);
        Route::post('/deliveries/{delivery}/status', [TransporterController::class, 'updateDeliveryStatus']);
        Route::post('/deliveries/{delivery}/accept', [DeliveryController::class, 'acceptDelivery']);
        Route::post('/deliveries/{delivery}/reject', [DeliveryController::class, 'rejectDelivery']);
        Route::post('/deliveries/{delivery}/negotiate', [DeliveryController::class, 'negotiateDelivery']);
        Route::get('/profile', [TransporterController::class, 'profile']);
        Route::put('/profile', [TransporterController::class, 'updateProfile']);
    });

    // Mobile app delivery/transporter aliases
    Route::get('/transporter/profile', [TransporterController::class, 'profile']);
    Route::get('/transporter/stats', [TransporterController::class, 'stats']);
    Route::get('/transporter/wallet', [TransporterController::class, 'wallet']);
    Route::get('/deliveries/available', [DeliveryController::class, 'availableDeliveries'])
        ->middleware('role:transporter');
    Route::get('/deliveries/my', [DeliveryController::class, 'myDeliveries']);
    Route::get('/deliveries/{delivery}', [DeliveryController::class, 'show']);
    Route::put('/deliveries/{delivery}/status', [DeliveryController::class, 'updateStatus']);
    Route::post('/deliveries/{delivery}/accept', [DeliveryController::class, 'acceptDelivery']);
    Route::get('/deliveries/{delivery}/tracking', [DeliveryController::class, 'tracking']);
    // Uber-style delivery: fares, request a driver for an order, cancel, rate the driver.
    Route::get('/delivery-rates', [DeliveryRequestController::class, 'rates']);
    Route::post('/deliveries/quote', [DeliveryRequestController::class, 'quote'])->middleware('throttle:30,1');
    Route::get('/orders/{order}/delivery', [DeliveryRequestController::class, 'forOrder']);
    Route::post('/orders/{order}/request-driver', [DeliveryRequestController::class, 'requestForOrder'])->middleware('throttle:20,1');
    Route::post('/deliveries/{delivery}/cancel', [DeliveryRequestController::class, 'cancel']);
    Route::post('/deliveries/{delivery}/rate', [DeliveryRequestController::class, 'rate']);

    // Req §4: signed-in devices (Guest Device sessions can be revoked remotely).
    // Du4Me assisted purchasing (Req §5–6)
    Route::prefix('assisted-sessions')->group(function () {
        Route::get('/shops', [\App\Http\Controllers\Api\AssistedSessionController::class, 'shops']);
        Route::post('/lookup', [\App\Http\Controllers\Api\AssistedSessionController::class, 'lookup'])->middleware('throttle:20,1');
        Route::post('/', [\App\Http\Controllers\Api\AssistedSessionController::class, 'store'])->middleware('throttle:10,1');
        Route::get('/', [\App\Http\Controllers\Api\AssistedSessionController::class, 'index']);
        Route::get('/incoming', [\App\Http\Controllers\Api\AssistedSessionController::class, 'incoming']);
        Route::get('/{session}', [\App\Http\Controllers\Api\AssistedSessionController::class, 'show'])->whereNumber('session');
        Route::post('/{session}/verify', [\App\Http\Controllers\Api\AssistedSessionController::class, 'verify'])->middleware('throttle:10,1');
        Route::put('/{session}/draft', [\App\Http\Controllers\Api\AssistedSessionController::class, 'saveDraft']);
        Route::post('/{session}/submit', [\App\Http\Controllers\Api\AssistedSessionController::class, 'submit']);
        Route::post('/{session}/cancel', [\App\Http\Controllers\Api\AssistedSessionController::class, 'cancel']);
        Route::post('/{session}/approve', [\App\Http\Controllers\Api\AssistedSessionController::class, 'approve']);
        Route::post('/{session}/decline', [\App\Http\Controllers\Api\AssistedSessionController::class, 'decline']);
        Route::post('/{session}/send-back', [\App\Http\Controllers\Api\AssistedSessionController::class, 'sendBack']);
        Route::post('/{session}/confirm', [\App\Http\Controllers\Api\AssistedSessionController::class, 'confirm']);
    });
    Route::get('/sessions', [\App\Http\Controllers\Api\SessionController::class, 'index']);
    Route::delete('/sessions/others', [\App\Http\Controllers\Api\SessionController::class, 'destroyOthers']);
    Route::delete('/sessions/{session}', [\App\Http\Controllers\Api\SessionController::class, 'destroy'])->whereNumber('session');

    // Create Order §9: Trusted Customer Stock View (owner issues/revokes; customer reads).
    Route::middleware(['role:business_owner', 'subscription.readonly'])->prefix('owner')->group(function () {
        Route::get('/businesses/{business}/trusted-access', [\App\Http\Controllers\Api\TrustedStockController::class, 'index']);
        Route::post('/businesses/{business}/trusted-access', [\App\Http\Controllers\Api\TrustedStockController::class, 'store']);
        Route::delete('/businesses/{business}/trusted-access/{access}', [\App\Http\Controllers\Api\TrustedStockController::class, 'revoke']);
    });
    // Create Order §3: Excel/CSV upload matched against THIS store only (preview; nothing saved).
    Route::post('/shops/{business}/orders/import', [\App\Http\Controllers\Api\OrderImportController::class, 'preview'])
        ->middleware('throttle:20,1');
    Route::post('/shops/{business}/trusted-view', [\App\Http\Controllers\Api\TrustedStockController::class, 'view'])
        ->middleware('throttle:6,1');
    Route::post('/deliveries/{delivery}/completion-code', [DeliveryController::class, 'issueCompletionCode']);
    Route::post('/deliveries/{delivery}/confirm-completion', [DeliveryController::class, 'confirmCompletion']);
    Route::post('/deliveries/{delivery}/incidents', [IncidentController::class, 'storeForDelivery']);
    Route::get('/deliveries/{delivery}/incidents', [IncidentController::class, 'indexForDelivery']);
    Route::get('/deliveries/{delivery}/chain', [IncidentController::class, 'chain']);
    Route::post('/deliveries/{delivery}/handover-report', [IncidentController::class, 'handoverReport']);
    Route::post('/deliveries/{delivery}/loading-cost', [IncidentController::class, 'reportLoadingCost']);
    Route::post('/deliveries/{delivery}/loading-cost/verify', [IncidentController::class, 'verifyLoadingCost']);
    Route::post('/deliveries/{delivery}/loading-cost/dispute', [IncidentController::class, 'disputeLoadingCost']);
    // D-09: customer-visible transporter selection
    Route::get('/deliveries/{delivery}/transporters', [DeliveryController::class, 'availableTransporters']);
    Route::post('/deliveries/{delivery}/select-transporter', [DeliveryController::class, 'selectTransporter']);

    // Incident Reporting (Transport spec §3–4): any signed-in user, My Reports
    Route::post('/incidents', [IncidentController::class, 'store']);
    Route::get('/incidents/mine', [IncidentController::class, 'mine']);
    Route::get('/incidents/{incident}', [IncidentController::class, 'show']);
    Route::post('/incidents/{incident}/respond', [IncidentController::class, 'respond']);
    Route::post('/incidents/{incident}/dispute', [IncidentController::class, 'dispute']);

    // Authorised M TAI reviewer (admin)
    Route::middleware('role:admin')->prefix('admin')->group(function () {
        Route::get('/incidents', [IncidentController::class, 'adminIndex']);
        Route::get('/incidents/{incident}', [IncidentController::class, 'adminShow']);
        Route::post('/incidents/{incident}/review', [IncidentController::class, 'review']);
        Route::post('/incidents/{incident}/shift', [IncidentController::class, 'shift']);
        Route::post('/incidents/{incident}/fees', [IncidentController::class, 'fees']);
        Route::post('/incidents/{incident}/responsibility', [IncidentController::class, 'responsibility']);
        Route::post('/deliveries/{delivery}/completion-code/invalidate', [DeliveryController::class, 'invalidateCompletionCode']);
    });

    // Shop browsing (public to authenticated users)
    Route::get('/shops/search', [ShopController::class, 'searchShops']);
    Route::get('/shops/{business}', [ShopController::class, 'openShop']);
    Route::get('/shops/{business}/products', [ShopController::class, 'shopProducts']);
    Route::get('/shop/products/{product}', [ShopController::class, 'productDetail']);

    // Reviews (public read, authenticated write)
    Route::get('/products/{product}/reviews', [ReviewController::class, 'index']);
    Route::post('/products/{product}/reviews', [ReviewController::class, 'store']);
    Route::put('/reviews/{review}', [ReviewController::class, 'update']);
    Route::delete('/reviews/{review}', [ReviewController::class, 'destroy']);

    // Wishlist
    Route::get('/wishlist', [WishlistController::class, 'index']);
    Route::post('/wishlist', [WishlistController::class, 'add']);
    Route::delete('/wishlist/{wishlist}', [WishlistController::class, 'remove']);
    Route::get('/wishlist/check/{product}', [WishlistController::class, 'check']);

    // Coupons - Customer
    Route::post('/coupons/validate', [CouponController::class, 'validateCoupon']);

    // Coupons - Business Owner
    Route::middleware(['role:business_owner','subscription.readonly'])->prefix('owner')->group(function () {
        Route::get('/businesses/{business}/coupons', [CouponController::class, 'index']);
        Route::post('/businesses/{business}/coupons', [CouponController::class, 'store']);
        Route::get('/businesses/{business}/coupons/{coupon}', [CouponController::class, 'show']);
        Route::put('/businesses/{business}/coupons/{coupon}', [CouponController::class, 'update']);
        Route::delete('/businesses/{business}/coupons/{coupon}', [CouponController::class, 'destroy']);
    });

    // Audit Logs (admin only)
    Route::middleware('role:admin')->prefix('admin')->group(function () {
        Route::get('/audit-logs', [AuditLogController::class, 'index']);
        Route::delete('/audit-logs/{auditLog}', [AuditLogController::class, 'destroy']);
    });

    // Cart (session-based - must start session)
    Route::middleware([
        \Illuminate\Cookie\Middleware\EncryptCookies::class,
        \Illuminate\Cookie\Middleware\AddQueuedCookiesToResponse::class,
        \Illuminate\Session\Middleware\StartSession::class,
    ])->group(function () {
        Route::get('/cart', [CartController::class, 'index']);
        Route::post('/cart', [CartController::class, 'add']);
        Route::put('/cart/{key}', [CartController::class, 'update']);
        Route::delete('/cart/{key}', [CartController::class, 'remove']);
        Route::delete('/cart', [CartController::class, 'clear']);
    });

    // Orders - Customer
    $checkoutSessionMiddleware = [
        \Illuminate\Cookie\Middleware\EncryptCookies::class,
        \Illuminate\Cookie\Middleware\AddQueuedCookiesToResponse::class,
        \Illuminate\Session\Middleware\StartSession::class,
    ];

    Route::post('/orders/checkout', [OrderController::class, 'checkout'])->middleware($checkoutSessionMiddleware);
    Route::post('/shops/{business}/orders', [OrderController::class, 'storeCheckout'])->middleware($checkoutSessionMiddleware);

    // Create Order §7: saved order templates, per customer + store
    Route::get('/shops/{business}/saved-orders', [SavedOrderController::class, 'index']);
    Route::post('/shops/{business}/saved-orders', [SavedOrderController::class, 'store']);
    Route::get('/saved-orders/{savedOrder}', [SavedOrderController::class, 'show']);
    Route::put('/saved-orders/{savedOrder}', [SavedOrderController::class, 'update']);
    Route::delete('/saved-orders/{savedOrder}', [SavedOrderController::class, 'destroy']);
    Route::get('/orders', [OrderController::class, 'myOrders']);
    Route::get('/orders/{order}', [OrderController::class, 'show']);

    // Personal shopping mode: available to every signed-in user regardless of
    // stored role or business subscription state.
    Route::prefix('personal')->group(function () use ($checkoutSessionMiddleware) {
        Route::post('/checkout', [OrderController::class, 'personalCheckout'])->middleware($checkoutSessionMiddleware);
        Route::post('/shops/{business}/orders', [OrderController::class, 'personalStoreCheckout'])->middleware($checkoutSessionMiddleware);
        Route::get('/du4me', [Du4meController::class, 'index']);
        Route::post('/du4me', [Du4meController::class, 'store']);
        Route::get('/du4me/{du4me}', [Du4meController::class, 'show']);
        Route::post('/du4me/{du4me}/confirm', [Du4meController::class, 'confirm']);
        Route::post('/du4me/{du4me}/cancel', [Du4meController::class, 'cancel']);
        Route::get('/orders', [OrderController::class, 'myOrders']);
        Route::get('/orders/{order}', [OrderController::class, 'personalShow']);
        Route::post('/orders/{order}/cancel', [OrderController::class, 'cancelOrder']);
        Route::get('/orders/{order}/reorder', [OrderController::class, 'reorder'])->middleware($checkoutSessionMiddleware);
        Route::get('/deliveries', [DeliveryController::class, 'customerDeliveries']);
        Route::get('/deliveries/{delivery}', [DeliveryController::class, 'personalShow']);
        Route::get('/wishlist', [WishlistController::class, 'index']);
        Route::post('/wishlist', [WishlistController::class, 'add']);
        Route::delete('/wishlist/{wishlist}', [WishlistController::class, 'remove']);
        Route::get('/wishlist/check/{product}', [WishlistController::class, 'check']);
    });

    // Orders - Business Owner
    Route::middleware('role:business_owner')->group(function () {
        Route::get('/owner/orders/stats', [OrderController::class, 'ownerOrderStats']);
        Route::get('/owner/orders', [OrderController::class, 'ownerOrders']);
        Route::post('/owner/orders/{order}/verify', [OrderController::class, 'verify']);
        Route::post('/owner/orders/{order}/status', [OrderController::class, 'updateStatus']);
        Route::post('/owner/orders/{order}/stock-confirmation', [OrderController::class, 'confirmStock']);
        Route::post('/owner/orders/{order}/claim', [OrderClaimController::class, 'claim']);
        Route::post('/owner/orders/{order}/release', [OrderClaimController::class, 'release']);
        Route::post('/owner/orders/{order}/stage', [OrderClaimController::class, 'stage']);
    });

    // Orders - Employee
    Route::middleware(['role:employee', 'permission:process_orders'])->group(function () {
        Route::post('/employee/orders/{order}/verify', [OrderController::class, 'verify']);
        Route::post('/employee/orders/{order}/status', [OrderController::class, 'updateStatus']);
        Route::post('/employee/orders/{order}/stock-confirmation', [OrderController::class, 'confirmStock'])->middleware('permission:process_orders');
        Route::post('/employee/orders/{order}/claim', [OrderClaimController::class, 'claim']);
        Route::post('/employee/orders/{order}/release', [OrderClaimController::class, 'release']);
        Route::post('/employee/orders/{order}/stage', [OrderClaimController::class, 'stage']);
    });

    // Receipt
    Route::get('/orders/{order}/receipt', [ReceiptController::class, 'generate']);
    Route::get('/orders/{order}/receipt/pdf', [ReceiptController::class, 'generatePdf']);
    Route::get('/orders/{order}/receipt/print', [ReceiptController::class, 'printReceipt']);

    // Barcode
    Route::get('/products/{product}/barcode', [BarcodeController::class, 'generate']);
    Route::post('/barcodes/order', [BarcodeController::class, 'generateForOrder']);

    // Export
    Route::middleware(['role:business_owner','subscription.readonly'])->prefix('owner')->group(function () {
        Route::get('/businesses/{business}/export/products', [ExportController::class, 'products']);
        Route::get('/businesses/{business}/export/orders', [ExportController::class, 'orders']);
        Route::get('/businesses/{business}/export/expenses', [ExportController::class, 'expenses']);
    });
});

// Language
use App\Http\Controllers\Api\LanguageController;
Route::post('/language/switch', [LanguageController::class, 'switch']);
Route::get('/language/current', [LanguageController::class, 'current']);
