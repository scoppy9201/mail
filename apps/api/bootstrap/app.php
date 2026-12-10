<?php

declare(strict_types=1);

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Route;
use Ommicom\Api\Auth\ApiKeyStore;
use Ommicom\Api\Brand\BrandStore;
use Ommicom\Api\Console\KeyCommand;
use Ommicom\Api\Http\Middleware\CompressResponse;
use Ommicom\Api\Http\Middleware\LimitRequestSize;
use Ommicom\Api\Http\Middleware\RequireApiKey;
use Ommicom\Api\Webhooks\WebhookStore;
use Ommicom\MailBuilder\MailBuilderServiceProvider;

// The app's own classes. Registered here rather than in composer.json, so a `composer install --no-dev` release works.
(require dirname(__DIR__, 3).'/vendor/autoload.php')->addPsr4('Ommicom\\Api\\', dirname(__DIR__).'/app/');

return Application::configure(basePath: dirname(__DIR__))
    ->withProviders([MailBuilderServiceProvider::class], withBootstrapProviders: false)
    ->withRouting(
        api: __DIR__.'/../routes/api.php',
        health: '/up',
        // The built website (apps/web/dist), when present: one PHP process then serves the UI and the API.
        then: fn () => Route::group([], __DIR__.'/../routes/ui.php'),
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Cheapest checks first: refuse oversized bodies, then requests over the per-IP rate, then do the work.
        $middleware->alias(['ommicom.key' => RequireApiKey::class]);
        $middleware->api(prepend: [LimitRequestSize::class, 'throttle:ommicom'], append: [CompressResponse::class]);
    })
    ->registered(function (Application $app): void {
        // The saved brand kit applies to every preview, render and audit that does not bring its own.
        $app->singleton(BrandStore::class);
        $app->singleton(ApiKeyStore::class);
        $app->singleton(WebhookStore::class);
        $app->bind('ommicom.brand', fn (Application $app) => $app->make(BrandStore::class)->get());
    })
    ->booted(function (): void {
        // OMMICOM_RATE_LIMIT requests per minute per IP (default 300; 0 = off). Counted in the file cache, so no database.
        RateLimiter::for('ommicom', function (Request $request) {
            $perMinute = (int) env('OMMICOM_RATE_LIMIT', 300);

            return $perMinute > 0 ? Limit::perMinute($perMinute)->by($request->ip()) : Limit::none();
        });
    })
    ->withCommands([KeyCommand::class])
    ->withExceptions()
    ->create();
