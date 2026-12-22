<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\Business;
use App\Models\Subscription;
use App\Support\Phone;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password;
use App\Mail\PasswordResetMail;
use Firebase\JWT\JWT;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\ValidationException;

class AuthApiController extends Controller
{
    public function login(Request $request)
    {
        $request->validate([
            'login' => 'required|string',
            'password' => 'required',
            'guest_device' => 'sometimes|boolean',
            'device_name' => 'nullable|string|max:120',
        ]);

        $login = trim((string) $request->login);
        $field = filter_var($login, FILTER_VALIDATE_EMAIL) ? 'email'
            : (Phone::isPhone($login) ? 'phone' : 'user_code');

        $user = $field === 'phone'
            ? User::whereIn('phone', Phone::variants($login))->first()
            : User::where($field, $login)->first();

        if (!$user || !Hash::check($request->password, $user->password)) {
            throw ValidationException::withMessages([
                'login' => [__('The login or password is incorrect.')],
            ]);
        }

        if (!$user->is_active) {
            throw ValidationException::withMessages([
                'login' => [__('Your account has been suspended.')],
            ]);
        }

        $token = $this->issueToken($request, $user);

        return response()->json([
            'user' => $user,
            'token' => $token,
            'guest_device' => $request->boolean('guest_device'),
            'idle_timeout_minutes' => $request->boolean('guest_device') ? self::GUEST_IDLE_MINUTES : null,
        ]);
    }

    /** Req §4: Guest Device sessions expire after inactivity and within one working day at most. */
    public const GUEST_IDLE_MINUTES = 10;

    private function issueToken(Request $request, User $user): string
    {
        $guest = $request->boolean('guest_device');
        $new = $user->createToken($guest ? 'guest-device' : 'auth-token', ['*'], $guest ? now()->addHours(12) : null);
        $new->accessToken->forceFill([
            'is_guest_device' => $guest,
            'device_label' => $request->input('device_name') ?: mb_substr((string) $request->userAgent(), 0, 120),
            'ip_address' => $request->ip(),
            'last_activity_at' => now(),
        ])->save();

        return $new->plainTextToken;
    }

    /**
     * Verify a Google ID token (from Google Identity Services) and
     * log in / create the matching user.
     */
    public function googleLogin(Request $request)
    {
        $request->validate([
            'id_token' => 'required|string',
            'nonce' => 'nullable|string|max:128',
        ]);

        $token = $this->verifyGoogleIdToken($request->id_token, $request->input('nonce'));

        if (!$token) {
            throw ValidationException::withMessages([
                'id_token' => [__('Google sign-in could not be verified.')],
            ]);
        }

        $googleId = $token['sub'];
        $email = $token['email'] ?? null;
        $name = $token['name'] ?? null;
        $avatar = $token['picture'] ?? null;

        if (!$email) {
            throw ValidationException::withMessages([
                'id_token' => [__('No email address was returned by Google.')],
            ]);
        }

        $user = User::where('google_id', $googleId)->first();

        if (!$user) {
            $user = User::where('email', $email)->first();
            if ($user && !$user->google_id) {
                // Link an existing account that was created with a password.
                $user->update(['google_id' => $googleId]);
            }
        }

        // Show the Google profile picture, unless the user uploaded their own photo.
        if ($user && $avatar) {
            $current = $user->getRawOriginal('avatar');
            if (!$current || str_contains($current, 'googleusercontent.com')) {
                if ($current !== $avatar) {
                    $user->update(['avatar' => $avatar]);
                }
            }
        }

        if (!$user) {
            $user = User::create([
                'name' => $name ?? explode('@', $email)[0],
                'email' => $email,
                'phone' => null,
                // users.password is NOT NULL; Google-only accounts get an unusable random one (reset-password sets a real one).
                'password' => Hash::make(\Illuminate\Support\Str::random(40)),
                'photo' => $avatar,
                'avatar' => $avatar,
                'google_id' => $googleId,
                'role' => 'customer',
                'user_code' => User::generateUserCode(),
            ]);
            // Load DB defaults (is_active etc.) that create() does not set on the model.
            $user->refresh();
        }

        if (!$user->is_active) {
            throw ValidationException::withMessages([
                'id_token' => [__('Your account has been suspended.')],
            ]);
        }

        $token = $user->createToken('auth-token')->plainTextToken;

        return response()->json([
            'user' => $user,
            'token' => $token,
        ]);
    }

    /**
     * Validate a Google sign-in ID token and return its claims, or null.
     *
     * Accepts tokens issued by Google directly (web popup / Android native sign-in,
     * audience = one of our OAuth client IDs) and, for older app builds, Firebase
     * ID tokens (audience = the Firebase project id).
     */
    protected function verifyGoogleIdToken(string $idToken, ?string $nonce = null): ?array
    {
        try {
            $jwt = explode('.', $idToken);
            if (count($jwt) !== 3) {
                return null;
            }

            $header = (array) JWT::jsonDecode(JWT::urlsafeB64Decode($jwt[0]));
            $claims = (array) JWT::jsonDecode(JWT::urlsafeB64Decode($jwt[1]));
            $kid = $header['kid'] ?? null;
            if (!$kid) {
                return null;
            }

            $direct = in_array($claims['iss'] ?? null, ['accounts.google.com', 'https://accounts.google.com'], true);
            $certsUrl = $direct
                ? 'https://www.googleapis.com/oauth2/v1/certs'
                : 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

            $pem = $this->fetchGooglePublicKey($certsUrl, $kid);
            if (!$pem) {
                \Log::warning('Could not resolve Google public key for kid=' . $kid);
                return null;
            }

            // Verifies the signature and exp/nbf/iat.
            $payload = (array) JWT::decode($idToken, new \Firebase\JWT\Key($pem, 'RS256'));

            if ($direct) {
                $allowed = array_filter(array_map('trim', explode(',', (string) config('services.google.client_id'))));
                if (!in_array($payload['aud'] ?? null, $allowed, true)) {
                    \Log::warning('Google ID token audience mismatch.');
                    return null;
                }
                // Only a verified Google email may sign in to (or link) an account.
                if (!filter_var($payload['email_verified'] ?? false, FILTER_VALIDATE_BOOLEAN)) {
                    return null;
                }
                if ($nonce !== null && ($payload['nonce'] ?? null) !== $nonce) {
                    \Log::warning('Google ID token nonce mismatch.');
                    return null;
                }
            } else {
                $projectId = config('services.firebase.project_id');
                if (!$projectId
                    || ($payload['aud'] ?? null) !== $projectId
                    || ($payload['iss'] ?? null) !== 'https://securetoken.google.com/' . $projectId) {
                    \Log::warning('Firebase ID token audience/issuer mismatch.');
                    return null;
                }
            }

            return $payload;
        } catch (\Throwable $e) {
            \Log::error('Google ID token verification failed: ' . $e->getMessage());
            return null;
        }
    }

    /**
     * Google's public signing certificate (PEM) for a key id. Keys rotate, so the set
     * is cached for 30 minutes and refetched when an unknown kid appears.
     */
    protected function fetchGooglePublicKey(string $url, string $kid): ?string
    {
        $cacheKey = 'google-certs:' . md5($url);
        try {
            $keys = \Illuminate\Support\Facades\Cache::remember($cacheKey, 1800, function () use ($url) {
                $response = \Illuminate\Support\Facades\Http::timeout(10)->get($url);

                return $response->successful() ? $response->json() : null;
            });

            if (!is_array($keys) || !isset($keys[$kid])) {
                \Illuminate\Support\Facades\Cache::forget($cacheKey);
                return null;
            }

            return $keys[$kid];
        } catch (\Throwable $e) {
            \Log::error('Failed to fetch Google certificates: ' . $e->getMessage());
            return null;
        }
    }

    public function registerCustomer(Request $request)
    {
        $this->normalizePhoneInput($request);

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|email|unique:users,email',
            'phone' => 'required|string|unique:users,phone',
            'password' => ['required', 'confirmed', Password::min(6)],
            'location' => 'nullable|string|max:255',
            'region' => 'nullable|string|max:255',
            'district' => 'nullable|string|max:255',
            'ward' => 'nullable|string|max:255',
            'street' => 'nullable|string|max:255',
            'road' => 'nullable|string|max:255',
            'age' => 'nullable|integer|min:13|max:120',
            'photo' => 'nullable|string|max:255',
            'nida_number' => 'nullable|string|max:50',
        ]);

        $this->ensurePhoneIsUnique($request);

        $user = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'phone' => $validated['phone'],
            'password' => Hash::make($validated['password']),
            'location' => $validated['location'] ?? $validated['region'] ?? null,
            'region' => $validated['region'] ?? null,
            'district' => $validated['district'] ?? null,
            'ward' => $validated['ward'] ?? null,
            'street' => $validated['street'] ?? null,
            'road' => $validated['road'] ?? null,
            'age' => $validated['age'] ?? null,
            'photo' => $validated['photo'] ?? null,
            'nida_number' => $validated['nida_number'] ?? null,
            'role' => 'customer',
            'user_code' => User::generateUserCode(),
        ]);

        $token = $user->createToken('auth-token')->plainTextToken;

        return response()->json([
            'user' => $user,
            'token' => $token,
        ], 201);
    }

    public function registerSeller(Request $request)
    {
        $this->normalizePhoneInput($request);

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|email|unique:users,email',
            'phone' => 'required|string|unique:users,phone',
            'password' => ['required', 'confirmed', Password::min(6)],
            'business_name' => 'required|string|max:255',
            'business_type' => 'required|string|max:255',
            'business_category' => 'required|string|max:255',
            'region' => 'required|string|max:255',
            'district' => 'required|string|max:255',
            'ward' => 'nullable|string|max:255',
            'street' => 'nullable|string|max:255',
            'road' => 'nullable|string|max:255',
            'payment_code' => 'nullable|string|max:50',
            'bank_account_number' => 'nullable|string|max:50',
            'business_logo' => 'nullable|string|max:255',
            'working_days' => 'nullable|array',
            'working_days.*' => 'string',
            'working_hours' => 'nullable|array',
            'working_hours.*' => 'string',
        ]);

        $this->ensurePhoneIsUnique($request);

        $user = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'phone' => $validated['phone'],
            'password' => Hash::make($validated['password']),
            'role' => 'business_owner',
            'user_code' => User::generateUserCode(),
        ]);

        $businessCode = Business::generateBusinessCode($validated['district']);

        $user->businesses()->create([
            'business_name' => $validated['business_name'],
            'business_code' => $businessCode,
            'business_type' => $validated['business_type'],
            'business_category' => $validated['business_category'],
            'region' => $validated['region'],
            'district' => $validated['district'],
            'ward' => $validated['ward'] ?? '-',
            'street' => $validated['street'] ?? '-',
            'road' => $validated['road'] ?? '-',
            'business_logo' => $validated['business_logo'] ?? null,
            'working_days' => $validated['working_days'] ?? null,
            'working_hours' => $validated['working_hours'] ?? null,
            'payment_code' => $validated['payment_code'] ?? '-',
            'bank_account_number' => $validated['bank_account_number'] ?? '-',
            'status' => 'pending',
        ]);

        $token = $user->createToken('auth-token')->plainTextToken;

        return response()->json([
            'user' => $user,
            'token' => $token,
        ], 201);
    }

    public function registerLogistic(Request $request)
    {
        $this->normalizePhoneInput($request);

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|email|unique:users,email',
            'phone' => 'required|string|unique:users,phone',
            'password' => ['required', 'confirmed', Password::min(6)],
            'vehicle_type' => 'required|string|max:255',
            'plate_number' => 'nullable|string|max:50',
            'region' => 'nullable|string|max:255',
        ]);

        $this->ensurePhoneIsUnique($request);

        $user = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'phone' => $validated['phone'],
            'password' => Hash::make($validated['password']),
            'role' => 'transporter',
            'user_code' => User::generateUserCode(),
        ]);

        $user->transporter()->create([
            'full_name' => $validated['name'],
            'phone' => $validated['phone'],
            'vehicle_type' => $validated['vehicle_type'],
            'plate_number' => $validated['plate_number'] ?? null,
            'region' => $validated['region'] ?? null,
            'is_active' => true,
            'is_online' => true,
        ]);

        $token = $user->createToken('auth-token')->plainTextToken;

        return response()->json([
            'user' => $user,
            'token' => $token,
        ], 201);
    }

    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()->delete();
        return response()->json(['message' => __('You have signed out.')]);
    }

    public function user(Request $request)
    {
        return response()->json($request->user());
    }

    /**
     * Read-only view of the signed-in identity, owned shops and subscription.
     *
     * This intentionally reports stored subscription state only. GRACE,
     * WARNING and DORMANT lifecycle behaviour remains an owner decision.
     */
    public function accountContext(Request $request)
    {
        $user = $request->user();

        $businesses = $user->businesses()
            ->get([
                'id', 'business_name', 'business_code', 'status', 'is_published',
                'business_type', 'business_category', 'region', 'district',
            ])
            ->map(fn ($business) => [
                'id' => $business->id,
                'business_name' => $business->business_name,
                'business_code' => $business->business_code,
                'status' => $business->status,
                'is_published' => (bool) $business->is_published,
                'business_type' => $business->business_type,
                'business_category' => $business->business_category,
                'region' => $business->region,
                'district' => $business->district,
            ])->values();

        $businessIds = $businesses->pluck('id')->all();

        $subscription = Subscription::query()
            ->where(function ($query) use ($user, $businessIds) {
                $query->where('user_id', $user->id)
                    ->orWhereIn('business_id', $businessIds);
            })
            ->when($user->current_business_id, function ($query, $currentBusinessId) {
                $query->orderByRaw('business_id = ? DESC', [$currentBusinessId]);
            })
            ->orderByDesc('start_date')
            ->orderByDesc('id')
            ->first();

        return response()->json([
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'phone' => $user->phone,
                'role' => $user->role,
                'user_code' => $user->user_code,
                'is_active' => (bool) $user->is_active,
                'is_verified' => (bool) $user->is_verified,
                'current_business_id' => $user->current_business_id,
            ],
            'businesses' => $businesses,
            'latest_subscription' => $subscription ? [
                'id' => $subscription->id,
                'business_id' => $subscription->business_id,
                'plan' => $subscription->plan,
                'performance_tier' => $subscription->performance_tier,
                'amount' => $subscription->amount,
                'status' => $subscription->status,
                'start_date' => $subscription->start_date?->toDateString(),
                'end_date' => $subscription->end_date?->toDateString(),
            ] : null,
        ]);
    }

    private function normalizePhoneInput(Request $request): void
    {
        if (! $request->filled('phone')) {
            return;
        }

        $request->merge([
            'phone' => Phone::normalize($request->input('phone')),
        ]);
    }

    private function ensurePhoneIsUnique(Request $request): void
    {
        $phone = $request->input('phone');

        if (! is_string($phone) || $phone === '') {
            return;
        }

        if (User::whereIn('phone', Phone::variants($phone))->exists()) {
            throw ValidationException::withMessages([
                'phone' => [__('This phone number is already registered.')],
            ]);
        }
    }

    public function forgotPassword(Request $request)
    {
        $request->validate([
            'email' => 'required|email|exists:users,email',
        ]);

        $user = User::where('email', $request->email)->first();
        $token = strtoupper(bin2hex(random_bytes(16)));

        DB::table('password_reset_tokens')->updateOrInsert(
            ['email' => $user->email],
            ['token' => Hash::make($token), 'created_at' => now()]
        );

        try {
            Mail::to($user->email)->send(new PasswordResetMail($user->email, $token));
        } catch (\Exception $e) {
            \Log::error('Failed to send password reset email: ' . $e->getMessage());
        }

        // Never return the token: it is only delivered by email.
        return response()->json([
            'message' => __('If that email is registered, a reset code has been sent to it.'),
        ]);
    }

    public function resetPassword(Request $request)
    {
        $request->validate([
            'email' => 'required|email|exists:users,email',
            'token' => 'required|string',
            'password' => ['required', 'confirmed', Password::min(6)],
        ], [
            'email.exists' => 'Barua pepe hii haijpatikani.',
            'token.required' => 'Tokeni inahitajika.',
            'password.confirmed' => 'Nenosiri hazifanani.',
        ]);

        $resetRecord = DB::table('password_reset_tokens')
            ->where('email', $request->email)
            ->first();

        if (!$resetRecord || !Hash::check($request->token, $resetRecord->token)) {
            return response()->json(['message' => __('This token is invalid or has expired.')], 422);
        }

        $tokenAge = now()->diffInMinutes($resetRecord->created_at);
        if ($tokenAge > 60) {
            DB::table('password_reset_tokens')->where('email', $request->email)->delete();
            return response()->json(['message' => __('This token has expired. Please request a new one.')], 422);
        }

        $user = User::where('email', $request->email)->first();
        $user->update(['password' => Hash::make($request->password)]);

        DB::table('password_reset_tokens')->where('email', $request->email)->delete();

        return response()->json(['message' => 'Nenosari limefanikiwa kubadilishwa. Sasa unaweza kuingia.']);
    }
}
