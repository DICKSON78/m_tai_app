<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;

class ProfileController extends Controller
{
    public function show(Request $request)
    {
        $user = $request->user()->load([
            'businesses:id,business_name,business_code',
            'customer:id,full_name,phone',
            'transporter:id,full_name,phone,vehicle_type,plate_number',
        ]);

        return response()->json($user);
    }

    public function update(Request $request)
    {
        $validated = $request->validate([
            'name' => 'sometimes|string|max:255',
            'phone' => 'sometimes|string|max:20',
            'email' => 'sometimes|email|unique:users,email,' . $request->user()->id,
            'region' => 'sometimes|nullable|string|max:255',
            'district' => 'sometimes|nullable|string|max:255',
            'ward' => 'sometimes|nullable|string|max:255',
            'street_or_area' => 'sometimes|nullable|string|max:255',
        ]);

        $user = $request->user();
        $user->update($validated);

        if (array_key_exists('region', $validated)) {
            $user->update(['location' => $validated['region'] ?? null]);
        }

        if (array_key_exists('street_or_area', $validated)) {
            $user->update(['street' => $validated['street_or_area'] ?? null]);
        }

        return response()->json([
            'message' => __('Profile updated.'),
            'user' => $request->user()->fresh(),
        ]);
    }

    public function changePassword(Request $request)
    {
        $validated = $request->validate([
            'current_password' => 'required|string',
            'new_password' => 'required|string|min:8|confirmed',
        ]);

        if (!Hash::check($validated['current_password'], $request->user()->password)) {
            return response()->json(['message' => __('The current password is incorrect.')], 422);
        }

        $request->user()->update([
            'password' => Hash::make($validated['new_password']),
        ]);

        return response()->json(['message' => 'Nenosiri limebadilishwa.']);
    }

    public function uploadAvatar(Request $request)
    {
        $request->validate([
            'avatar' => 'required|image|max:2048',
        ]);

        $path = $request->file('avatar')->store('avatars', 'public');
        $request->user()->update(['avatar' => $path]);

        return response()->json([
            'message' => __('Profile photo updated.'),
            'avatar' => Storage::url($path),
        ]);
    }

    public function destroy(Request $request)
    {
        $request->user()->delete();

        return response()->json([
            'message' => __('Account deleted.'),
        ]);
    }
}
