<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        api: __DIR__.'/../routes/api.php',
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->web(append: [\App\Http\Middleware\SetLocale::class]);
        $middleware->api(append: [\App\Http\Middleware\SetLocale::class, \App\Http\Middleware\GuestDeviceIdleTimeout::class]);
        $middleware->alias([
            'role' => \App\Http\Middleware\RoleMiddleware::class,
            'permission' => \App\Http\Middleware\EmployeePermissionMiddleware::class,
            'audit' => \App\Http\Middleware\AuditLogMiddleware::class,
            'security' => \App\Http\Middleware\SecurityHeadersMiddleware::class,
            'locale' => \App\Http\Middleware\SetLocale::class,
            'subscription.readonly' => \App\Http\Middleware\SubscriptionReadOnlyMiddleware::class,
        ]);
        $middleware->api(prepend: [
            \Illuminate\Http\Middleware\HandleCors::class,
            \App\Http\Middleware\AuditLogMiddleware::class,
        ]);
        $middleware->prepend([
            \App\Http\Middleware\SecurityHeadersMiddleware::class,
        ]);
        $middleware->trustProxies(
            at: '0.0.0.0/0',
            headers: Request::HEADER_X_FORWARDED_FOR |
                     Request::HEADER_X_FORWARDED_HOST |
                     Request::HEADER_X_FORWARDED_PORT |
                     Request::HEADER_X_FORWARDED_PROTO |
                     Request::HEADER_X_FORWARDED_AWS_ELB
        );
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*'),
        );
    })->create();
