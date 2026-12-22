<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\Business;
use App\Models\Subscription;
use App\Support\Phone;
use App\Models\OtpCode;
use App\Services\EmailOtp;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password;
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
            'device_id' => 'nullable|string|max:120',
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

        if ($challenge = $this->otpChallengeFor($request, $user)) {
            return $challenge;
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

    private function issueToken(Request $request, User $user, ?bool $guest = null, ?string $deviceName = null): string
    {
        $guest ??= $request->boolean('guest_device');
        $new = $user->createToken($guest ? 'guest-device' : 'auth-token', ['*'], $guest ? now()->addHours(12) : null);
        $new->accessToken->forceFill([
            'is_guest_device' => $guest,
            'device_label' => ($deviceName ?? $request->input('device_name')) ?: mb_substr((string) $request->userAgent(), 0, 120),
            'ip_address' => $request->ip(),
            'last_activity_at' => now(),
        ])->save();

        return $new->plainTextToken;
    }

    /**
     * Email code needed before a session is issued: an email that was never confirmed
     * (new account), a shared/guest device, or a device this user has not used before.
     */
    private function otpChallengeFor(Request $request, User $user)
    {
        if (!EmailOtp::appliesTo($user)) {
            return null;
        }

        $deviceHash = EmailOtp::deviceHash($request->input('device_id'));
        $guest = $request->boolean('guest_device');

        if ($user->email_verified_at && !$guest && EmailOtp::isTrusted($user, $deviceHash)) {
            EmailOtp::trust($user, $deviceHash, $request->input('device_name'));
            return null;
        }

        $purpose = $user->email_verified_at ? 'login' : 'verify';
        $otp = EmailOtp::issue($user, $purpose, [
            'device_hash' => $deviceHash,
            'guest_device' => $guest,
            'device_name' => $request->input('device_name') ?: mb_substr((string) $request->userAgent(), 0, 120),
        ]);

        return $this->challengeResponse($otp, $user);
    }

    private function challengeResponse(OtpCode $otp, User $user, int $status = 200)
    {
        return response()->json([
            'otp_required' => true,
            'challenge' => $otp->id,
            'purpose' => $otp->purpose,
            'email' => EmailOtp::mask($user->email),
            'expires_in' => EmailOtp::TTL_MINUTES * 60,
            'resend_in' => EmailOtp::RESEND_SECONDS,
        ], $status);
    }

    /** Finish a login/registration that asked for an email code: returns the session. */
    public function verifyOtp(Request $request)
    {
        $data = $request->validate([
            'challenge' => 'required|uuid',
            'code' => 'required|string|max:12',
        ]);

        $otp = OtpCode::whereKey($data['challenge'])->whereIn('purpose', ['login', 'verify'])->first();
        if (!$otp) {
            throw ValidationException::withMessages(['code' => [__('This code has expired. Please sign in again.')]]);
        }

        EmailOtp::verify($otp, $data['code']);

        $user = $otp->user;
        if (!$user || !$user->is_active) {
            throw ValidationException::withMessages(['code' => [__('Your account has been suspended.')]]);
        }

        if (!$user->email_verified_at) {
            $user->forceFill(['email_verified_at' => now()])->save();
        }
        if (!$otp->guest_device) {
            EmailOtp::trust($user, $otp->device_hash, $otp->device_name);
        }

        $token = $this->issueToken($request, $user, $otp->guest_device, $otp->device_name);

        return response()->json([
            'user' => $user->fresh(),
            'token' => $token,
            'guest_device' => $otp->guest_device,
            'idle_timeout_minutes' => $otp->guest_device ? self::GUEST_IDLE_MINUTES : null,
        ]);
    }

    public function resendOtp(Request $request)
    {
        $data = $request->validate(['challenge' => 'required|uuid']);

        $otp = OtpCode::whereKey($data['challenge'])->first();
        if (!$otp) {
            throw ValidationException::withMessages(['code' => [__('This code has expired. Please sign in again.')]]);
        }

        EmailOtp::resend($otp);

        return response()->json([
            'message' => __('A new code has been sent.'),
            'resend_in' => EmailOtp::RESEND_SECONDS,
            'expires_in' => EmailOtp::TTL_MINUTES * 60,
        ]);
    }

    /** Sign-up with Google (seller/transporter/customer forms): the verified Google email replaces typing one + a password. */
    private function googleSignup(Request $request): ?array
    {
        if (!$request->filled('google_id_token')) {
            return null;
        }

        $claims = $this->verifyGoogleIdToken((string) $request->input('google_id_token'));
        if (!$claims || empty($claims['email'])) {
            throw ValidationException::withMessages(['google_id_token' => [__('Google sign-in could not be verified.')]]);
        }
        $request->merge(['email' => $claims['email'], 'name' => $request->input('name') ?: ($claims['name'] ?? null)]);

        return $claims;
    }

    /** Session for a new account, or an email code first when the email still has to be confirmed. */
    private function afterRegistration(Request $request, User $user, ?array $google)
    {
        if ($google) {
            $user->forceFill([
                'google_id' => $google['sub'],
                'avatar' => $google['picture'] ?? null,
                'email_verified_at' => now(),
            ])->save();
            EmailOtp::trust($user, EmailOtp::deviceHash($request->input('device_id')), $request->input('device_name'));
        } elseif (EmailOtp::appliesTo($user)) {
            $otp = EmailOtp::issue($user, 'verify', [
                'device_hash' => EmailOtp::deviceHash($request->input('device_id')),
                'device_name' => $request->input('device_name') ?: mb_substr((string) $request->userAgent(), 0, 120),
            ]);

            return $this->challengeResponse($otp, $user, 201);
        }

        $token = $this->issueToken($request, $user, false);

        return response()->json([
            'user' => $user->fresh(),
            'token' => $token,
        ], 201);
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

        // Google already confirmed this email.
        if (!$user->email_verified_at) {
            $user->forceFill(['email_verified_at' => now()])->save();
        }
        EmailOtp::trust($user, EmailOtp::deviceHash($request->input('device_id')), $request->input('device_name'));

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
        $google = $this->googleSignup($request);
        if ($existing = $this->existingAccount($request, $google)) {
            return $this->joinExistingAccount($request, $existing, $google, 'customer', [], null);
        }

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|email|unique:users,email',
            'phone' => 'required|string|unique:users,phone',
            'password' => [$google ? 'nullable' : 'required', 'confirmed', Password::min(6)],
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
            'password' => Hash::make($validated['password'] ?? \Illuminate\Support\Str::random(40)),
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

        return $this->afterRegistration($request, $user, $google);
    }

    public function registerSeller(Request $request)
    {
        $this->normalizePhoneInput($request);
        $google = $this->googleSignup($request);
        if ($existing = $this->existingAccount($request, $google)) {
            return $this->joinExistingAccount($request, $existing, $google, 'business_owner', $this->shopRules(), fn (User $u, array $v) => $this->createShopFor($u, $v));
        }

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|email|unique:users,email',
            'phone' => 'required|string|unique:users,phone',
            'password' => [$google ? 'nullable' : 'required', 'confirmed', Password::min(6)],
        ] + $this->shopRules());

        $this->ensurePhoneIsUnique($request);

        $user = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'phone' => $validated['phone'],
            'password' => Hash::make($validated['password'] ?? \Illuminate\Support\Str::random(40)),
            'role' => 'business_owner',
            'user_code' => User::generateUserCode(),
        ]);

        $this->createShopFor($user, $validated);

        return $this->afterRegistration($request, $user, $google);
    }

    /** Shop fields asked for when someone becomes a business owner. */
    private function shopRules(): array
    {
        return [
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
        ];
    }

    private function createShopFor(User $user, array $validated): void
    {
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
    }

    public function registerLogistic(Request $request)
    {
        $this->normalizePhoneInput($request);
        $google = $this->googleSignup($request);
        if ($existing = $this->existingAccount($request, $google)) {
            return $this->joinExistingAccount($request, $existing, $google, 'transporter', $this->vehicleRules(), fn (User $u, array $v) => $this->createTransporterFor($u, $v));
        }

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|email|unique:users,email',
            'phone' => 'required|string|unique:users,phone',
            'password' => [$google ? 'nullable' : 'required', 'confirmed', Password::min(6)],
        ] + $this->vehicleRules());

        $this->ensurePhoneIsUnique($request);

        $user = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'phone' => $validated['phone'],
            'password' => Hash::make($validated['password'] ?? \Illuminate\Support\Str::random(40)),
            'role' => 'transporter',
            'user_code' => User::generateUserCode(),
        ]);

        $this->createTransporterFor($user, $validated);

        return $this->afterRegistration($request, $user, $google);
    }

    private function vehicleRules(): array
    {
        return [
            'vehicle_type' => 'required|string|max:255',
            'plate_number' => 'nullable|string|max:50',
            'region' => 'nullable|string|max:255',
        ];
    }

    private function createTransporterFor(User $user, array $validated): void
    {
        $fields = [
            'vehicle_type' => $validated['vehicle_type'],
            'plate_number' => $validated['plate_number'] ?? null,
            'region' => $validated['region'] ?? null,
            'is_active' => true,
        ];

        if ($user->transporter) {
            $user->transporter->update($fields);
            return;
        }

        $user->transporter()->create($fields + [
            'full_name' => $user->name,
            'phone' => $user->phone,
            'is_online' => true,
        ]);
    }

    /**
     * The account an email (or Google account) already belongs to, if any. Registering
     * again with it adds the new role to that account instead of failing.
     */
    private function existingAccount(Request $request, ?array $google): ?User
    {
        $email = trim((string) $request->input('email'));
        if ($email === '' && !$google) {
            return null;
        }

        return User::query()
            ->when($email !== '', fn ($q) => $q->where('email', $email))
            ->when($google, fn ($q) => $q->orWhere('google_id', $google['sub']))
            ->first();
    }

    /**
     * Same person, new role: they prove the account is theirs (its password or its Google
     * account), give the details the role needs, and the role is added to that account.
     */
    private function joinExistingAccount(Request $request, User $user, ?array $google, string $role, array $rules, ?callable $attach)
    {
        if (!in_array($user->role, User::JOINABLE_ROLES, true)) {
            throw ValidationException::withMessages(['email' => [__('This email already has an M-TAI account. Please sign in instead.')]]);
        }

        $proved = $google
            ? ($user->google_id === $google['sub'] || strcasecmp((string) $user->email, (string) $google['email']) === 0)
            : ($request->filled('password') && Hash::check((string) $request->input('password'), $user->password));

        if (!$proved) {
            throw ValidationException::withMessages(['email' => [__('This email already has an M-TAI account. Use the same password as that account to add this role to it.')]]);
        }

        if (!$user->is_active) {
            throw ValidationException::withMessages(['email' => [__('Your account has been suspended.')]]);
        }

        $validated = $rules ? $request->validate($rules) : [];
        $this->addRoleTo($user, $role, $validated, $attach);

        if ($google) {
            $user->forceFill([
                'google_id' => $user->google_id ?: $google['sub'],
                'email_verified_at' => $user->email_verified_at ?: now(),
            ])->save();
            EmailOtp::trust($user, EmailOtp::deviceHash($request->input('device_id')), $request->input('device_name'));
        } elseif ($challenge = $this->otpChallengeFor($request, $user)) {
            return $challenge;
        }

        return response()->json([
            'user' => $user->fresh(),
            'token' => $this->issueToken($request, $user, false),
            'role_added' => $role,
        ]);
    }

    private function addRoleTo(User $user, string $role, array $validated, ?callable $attach): void
    {
        DB::transaction(function () use ($user, $role, $validated, $attach) {
            $needsRecord = match ($role) {
                'business_owner' => !$user->businesses()->exists(),
                'transporter' => !$user->transporter()->exists(),
                default => false,
            };
            if ($attach && ($needsRecord || !$user->holdsRole($role))) {
                $attach($user, $validated);
            }
            $user->grantRole($role);
        });
    }

    /** Signed in: become a business owner / driver / customer on the same account. */
    public function addRole(Request $request, string $role)
    {
        $user = $request->user();
        abort_unless(in_array($role, User::JOINABLE_ROLES, true), 404);

        if (!in_array($user->role, User::JOINABLE_ROLES, true)) {
            return response()->json(['message' => __('This account cannot add other roles.')], 403);
        }

        [$rules, $attach] = match ($role) {
            'business_owner' => [$this->shopRules(), fn (User $u, array $v) => $this->createShopFor($u, $v)],
            'transporter' => [$this->vehicleRules(), fn (User $u, array $v) => $this->createTransporterFor($u, $v)],
            default => [[], null],
        };

        $this->addRoleTo($user, $role, $user->holdsRole($role) ? [] : $request->validate($rules), $user->holdsRole($role) ? null : $attach);

        return response()->json(['user' => $user->fresh(), 'role_added' => $role]);
    }

    /** Switch which of the account's roles is in use. */
    public function switchRole(Request $request)
    {
        $user = $request->user();
        $request->validate(['role' => 'required|string']);
        $role = (string) $request->input('role');

        if (!$user->holdsRole($role)) {
            return response()->json(['message' => __('This account does not have that role yet.')], 422);
        }

        $user->forceFill(['role' => $role])->save();

        return response()->json(['user' => $user->fresh()]);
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

    /** Emails a 6-digit reset code. Same answer whether or not the email exists. */
    public function forgotPassword(Request $request)
    {
        $request->validate(['email' => 'required|email']);

        $user = User::where('email', $request->email)->first();
        if ($user && $user->is_active) {
            try {
                EmailOtp::issue($user, 'reset');
            } catch (ValidationException $e) {
                // Mail failure: still the same answer, so this can't be used to probe accounts.
            }
        }

        // Never return the code: it is only delivered by email.
        return response()->json([
            'message' => __('If that email is registered, a reset code has been sent to it.'),
            'email' => EmailOtp::mask($request->email),
            'expires_in' => EmailOtp::TTL_MINUTES * 60,
            'resend_in' => EmailOtp::RESEND_SECONDS,
        ]);
    }

    public function resetPassword(Request $request)
    {
        // Older clients send the code as "token".
        if (!$request->filled('code') && $request->filled('token')) {
            $request->merge(['code' => $request->input('token')]);
        }

        $request->validate([
            'email' => 'required|email',
            'code' => 'required|string|max:12',
            'password' => ['required', 'confirmed', Password::min(6)],
        ], [
            'code.required' => __('Enter the code we emailed you.'),
            'password.confirmed' => __('The passwords do not match.'),
        ]);

        $user = User::where('email', $request->email)->first();
        $otp = $user
            ? OtpCode::where('user_id', $user->id)->where('purpose', 'reset')->whereNull('consumed_at')->latest()->first()
            : null;

        if (!$otp) {
            throw ValidationException::withMessages(['code' => [__('This code is invalid or has expired.')]]);
        }

        EmailOtp::verify($otp, (string) $request->input('code'));

        $user->forceFill([
            'password' => Hash::make($request->password),
            'email_verified_at' => $user->email_verified_at ?? now(),
        ])->save();
        // Sign out everywhere: whoever had the old password loses access.
        $user->tokens()->delete();

        return response()->json(['message' => __('Your password has been changed. You can now sign in.')]);
    }
}
