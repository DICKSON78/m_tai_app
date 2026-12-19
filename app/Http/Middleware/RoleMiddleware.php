<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RoleMiddleware
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        if (!auth()->check()) {
            return $request->expectsJson()
                ? response()->json(['message' => __('Unauthenticated. Please sign in.')], 401)
                : redirect()->route('login');
        }

        if (!in_array(auth()->user()->role, $roles)) {
            return $request->expectsJson()
                ? response()->json(['message' => __('You do not have access to this page.')], 403)
                : abort(403, __('You do not have access to this page.'));
        }

        return $next($request);
    }
}
