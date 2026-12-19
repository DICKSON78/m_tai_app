<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\Category;
use App\Models\Customer;
use App\Models\Delivery;
use App\Models\DeliveryIncident;
use App\Models\Du4meRequest;
use App\Models\Employee;
use App\Models\Order;
use App\Models\Product;
use App\Models\SavedOrder;
use App\Models\Subscription;
use App\Models\Transporter;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/**
 * Endpoint sweep: every GET route under /api is called as each role with
 * realistic fixtures. No route may answer 500, and role-gated route groups
 * must not answer 200 to the wrong role.
 */
class ApiRouteSmokeTest extends TestCase
{
    use RefreshDatabase;

    /** Routes that stream files or call external services. */
    private const SKIP = [
        'api/exports/',
        '/pdf',
        '/print',
        '/download',
    ];

    private array $ids = [];

    private array $users = [];

    protected function setUp(): void
    {
        parent::setUp();
        // Surface the exception message in failures instead of "Server Error".
        config(['app.debug' => true]);

        $owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $business = Business::factory()->create(['user_id' => $owner->id]);
        $owner->update(['current_business_id' => $business->id]);
        $category = Category::create(['business_id' => $business->id, 'name' => 'General', 'slug' => 'general']);
        $product = Product::factory()->create(['business_id' => $business->id, 'category_id' => $category->id, 'is_published' => true, 'is_draft' => false]);

        $customerUser = User::factory()->create(['role' => 'customer', 'is_active' => true]);
        $customer = Customer::create(['business_id' => $business->id, 'user_id' => $customerUser->id, 'full_name' => 'Buyer', 'phone' => '0711000009', 'customer_code' => 'C-9']);
        $order = Order::create([
            'business_id' => $business->id, 'customer_id' => $customer->id, 'transaction_code' => Order::generateTransactionCode(),
            'subtotal' => 1000, 'discount' => 0, 'tax' => 0, 'total' => 1000, 'status' => 'pending', 'payment_status' => 'unpaid',
        ]);

        $employeeUser = User::factory()->create(['role' => 'employee', 'is_active' => true]);
        $employee = Employee::create([
            'user_id' => $employeeUser->id, 'business_id' => $business->id, 'name' => 'Staff',
            'phone' => '0711000010', 'position' => 'manager', 'salary' => 0, 'is_active' => true,
        ]);

        $transporterUser = User::factory()->create(['role' => 'transporter', 'is_active' => true]);
        $transporter = Transporter::create([
            'user_id' => $transporterUser->id, 'full_name' => 'Driver', 'phone' => '0711000011',
            'vehicle_type' => 'lorry', 'plate_number' => 'T111AAA', 'is_active' => true, 'is_online' => true,
        ]);
        $delivery = Delivery::create([
            'business_id' => $business->id, 'order_id' => $order->id, 'customer_id' => $customer->id, 'transporter_id' => $transporter->id,
            'goods_category' => 'sealed', 'item_description' => 'Box', 'quantity' => 1,
            'pickup_location' => 'A', 'destination' => 'B', 'offered_price' => 1000, 'status' => 'in_transit',
        ]);
        $incident = DeliveryIncident::create([
            'delivery_id' => $delivery->id, 'reported_by' => $transporterUser->id, 'reporter_role' => 'transporter',
            'incident_type' => 'breakdown', 'status' => 'submitted', 'location' => 'X',
        ]);
        $saved = SavedOrder::create(['user_id' => $customerUser->id, 'business_id' => $business->id, 'name' => 'List']);
        $du4me = Du4meRequest::create(['user_id' => $customerUser->id, 'business_id' => $business->id, 'title' => 'Buy', 'status' => 'requested']);
        $subscription = Subscription::create([
            'business_id' => $business->id, 'user_id' => $owner->id, 'plan' => 'basic', 'amount' => 1000,
            'status' => 'active', 'start_date' => now()->subDay()->toDateString(), 'end_date' => now()->addMonth()->toDateString(),
        ]);
        $admin = User::factory()->create(['role' => 'admin', 'is_active' => true]);

        $this->users = [
            'guest' => null,
            'admin' => $admin,
            'business_owner' => $owner,
            'employee' => $employeeUser,
            'customer' => $customerUser,
            'transporter' => $transporterUser,
        ];

        $this->ids = [
            'business' => $business->id, 'product' => $product->id, 'category' => $category->id,
            'customer' => $customer->id, 'order' => $order->id, 'employee' => $employee->id,
            'delivery' => $delivery->id, 'incident' => $incident->id, 'savedOrder' => $saved->id,
            'du4me' => $du4me->id, 'subscription' => $subscription->id, 'user' => $customerUser->id,
        ];
    }

    public function test_no_get_endpoint_returns_server_error_for_any_role(): void
    {
        $routes = collect(Route::getRoutes()->getRoutes())
            ->filter(fn ($r) => str_starts_with($r->uri(), 'api/') && in_array('GET', $r->methods(), true))
            ->reject(fn ($r) => collect(self::SKIP)->contains(fn ($s) => str_contains($r->uri(), $s)));

        $this->assertGreaterThan(200, $routes->count());

        $failures = [];
        $leaks = [];

        foreach ($routes as $route) {
            $uri = '/'.preg_replace_callback('/\{(\w+)\??\}/', fn ($m) => (string) ($this->ids[$m[1]] ?? 999999), $route->uri());
            $middleware = $route->gatherMiddleware();
            $roleGate = collect($middleware)->first(fn ($m) => is_string($m) && str_starts_with($m, 'role:'));
            $allowedRoles = $roleGate ? explode(',', substr($roleGate, 5)) : null;

            foreach ($this->users as $role => $user) {
                $this->app['auth']->forgetGuards();
                $request = $user ? $this->actingAs($user, 'sanctum') : $this;
                $response = $request->getJson($uri);
                $status = $response->getStatusCode();

                if ($status >= 500) {
                    $failures[] = sprintf('%s %s as %s => %d %s', 'GET', $uri, $role, $status, mb_substr((string) ($response->json('message') ?? ''), 0, 220).' @ '.basename((string) $response->json('file')).':'.$response->json('line'));
                }

                if ($allowedRoles && $user && $user->role !== 'admin' && ! in_array($user->role, $allowedRoles, true) && $status === 200) {
                    $leaks[] = "GET {$uri} as {$role} => 200 (route requires {$roleGate})";
                }
                if ($allowedRoles && ! $user && $status === 200) {
                    $leaks[] = "GET {$uri} as guest => 200 (route requires {$roleGate})";
                }
            }
        }

        $this->assertSame([], $failures, "Server errors:\n".implode("\n", $failures));
        $this->assertSame([], $leaks, "Role leaks:\n".implode("\n", $leaks));
    }

    /**
     * Mutations with an empty body must be rejected with 4xx (validation,
     * permission, state) and never crash.
     */
    public function test_no_mutation_endpoint_crashes_on_empty_payload(): void
    {
        $routes = collect(Route::getRoutes()->getRoutes())
            ->filter(fn ($r) => str_starts_with($r->uri(), 'api/') && array_intersect(['POST', 'PUT', 'PATCH', 'DELETE'], $r->methods()))
            ->reject(fn ($r) => collect(self::SKIP)->contains(fn ($s) => str_contains($r->uri(), $s)))
            // Logout/delete-account/sign-out-devices would invalidate the acting user mid-sweep
            // (covered by their own tests, e.g. GuestDeviceSessionTest).
            ->reject(fn ($r) => preg_match('#^api/(logout|profile/delete|account/delete|sessions)#', $r->uri()));

        $failures = [];
        foreach ($routes as $route) {
            $method = collect(['POST', 'PUT', 'PATCH', 'DELETE'])->first(fn ($m) => in_array($m, $route->methods(), true));
            $uri = '/'.preg_replace_callback('/\{(\w+)\??\}/', fn ($m) => (string) ($this->ids[$m[1]] ?? 999999), $route->uri());

            foreach ($this->users as $role => $user) {
                if ($method === 'DELETE' && $user && $user->role === 'admin') {
                    continue; // admin deletes would remove shared fixtures for later routes
                }
                $this->app['auth']->forgetGuards();
                $request = $user ? $this->actingAs($user->fresh() ?? $user, 'sanctum') : $this;
                $response = $request->json($method, $uri, []);
                if ($response->getStatusCode() >= 500) {
                    $failures[] = sprintf('%s %s as %s => %d %s @ %s:%s', $method, $uri, $role, $response->getStatusCode(),
                        mb_substr((string) $response->json('message'), 0, 200), basename((string) $response->json('file')), $response->json('line'));
                }
            }
        }

        $this->assertSame([], $failures, "Server errors:\n".implode("\n", $failures));
    }
}
