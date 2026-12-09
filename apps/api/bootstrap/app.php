<?php

declare(strict_types=1);

use Illuminate\Foundation\Application;
use Illuminate\Support\Facades\Route;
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
    ->withMiddleware()
    ->withExceptions()
    ->create();
