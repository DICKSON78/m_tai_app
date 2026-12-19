<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\App;
use Symfony\Component\HttpFoundation\Response;

/**
 * Resolve the request language. English is the default (P9-05).
 * Order: X-Locale header → user's saved preference → session → Accept-Language → en.
 */
class SetLocale
{
    public const SUPPORTED = ['en', 'sw'];

    public function handle(Request $request, Closure $next): Response
    {
        $locale = $this->resolve($request);

        App::setLocale($locale);
        $request->setLocale($locale);

        $response = $next($request);
        $response->headers->set('Content-Language', $locale);

        return $response;
    }

    private function resolve(Request $request): string
    {
        $header = $this->normalize($request->header('X-Locale'));
        if ($header) {
            return $header;
        }

        try {
            $user = $request->user() ?? $request->user('sanctum');
        } catch (\Throwable) {
            $user = null;
        }
        if ($user && ($pref = $this->normalize($user->locale ?? null))) {
            return $pref;
        }

        if ($request->hasSession() && ($sess = $this->normalize($request->session()->get('locale')))) {
            return $sess;
        }

        $accept = $this->normalize($request->getPreferredLanguage(self::SUPPORTED));
        // Browsers always send Accept-Language; only honour an explicit Swahili preference
        // that the client put first, so English stays the default.
        if ($accept === 'sw' && str_starts_with(strtolower((string) $request->header('Accept-Language')), 'sw')) {
            return 'sw';
        }

        return 'en';
    }

    private function normalize(?string $value): ?string
    {
        if (! $value) {
            return null;
        }
        $code = strtolower(substr(trim($value), 0, 2));

        return in_array($code, self::SUPPORTED, true) ? $code : null;
    }
}
