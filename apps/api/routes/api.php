<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Route;
use Ommicom\Api\Http\Controllers\V1\AuditController;
use Ommicom\Api\Http\Controllers\V1\BrandController;
use Ommicom\Api\Http\Controllers\V1\HealthController;
use Ommicom\Api\Http\Controllers\V1\InboxPreviewController;
use Ommicom\Api\Http\Controllers\V1\KeyController;
use Ommicom\Api\Http\Controllers\V1\PreviewController;
use Ommicom\Api\Http\Controllers\V1\RenderController;
use Ommicom\Api\Http\Controllers\V1\SendController;
use Ommicom\Api\Http\Controllers\V1\SlotController;
use Ommicom\Api\Http\Controllers\V1\TemplateController;
use Ommicom\Api\Http\Controllers\V1\WebhookController;
use Ommicom\Api\Http\Middleware\CacheResponse;

/*
| Ommicom Mail REST API, mounted at /api/v1. Stateless JSON, no CSRF.
|
|   GET  /api/v1/health     server status
|   GET  /api/v1/slots      block types and their fields
|   POST /api/v1/previews   editor preview (with slot markers)
|   POST /api/v1/renders    final email HTML (+ plain text)
|   POST /api/v1/audits     pre-send audit report
|
|   GET    /api/v1/templates                  saved templates (?q=, ?category=)
|   POST   /api/v1/templates                  save a template
|   GET    /api/v1/templates/{id}             one template, with its document
|   PATCH  /api/v1/templates/{id}             rename, recategorise or replace the document
|   POST   /api/v1/templates/{id}/duplicates  copy a template
|   DELETE /api/v1/templates/{id}             delete a template
|
|   GET    /api/v1/brand                      the brand kit
|   PUT    /api/v1/brand                      save the brand kit
|
|   POST   /api/v1/inbox-previews             the email in Apple Mail, Gmail, Outlook, phones (local approximation)
|   GET    /api/v1/sends                      how test emails go out
|   POST   /api/v1/sends                      send a test email
|
|   GET|POST /api/v1/keys, DELETE /api/v1/keys/{id}             API keys with scopes
|   GET|POST /api/v1/webhooks, DELETE /api/v1/webhooks/{id}     webhooks, POST /api/v1/webhooks/{id}/tests pings one
|
| Each group needs a key with its scope (RequireApiKey); with no keys set at all the API is open.
*/

Route::prefix('v1')->name('v1.')->group(function (): void {
    Route::get('health', HealthController::class)->name('health');

    Route::middleware(CacheResponse::class)->group(function (): void {
        Route::get('slots', [SlotController::class, 'index'])->name('slots.index');
        Route::post('previews', [PreviewController::class, 'store'])->name('previews.store');
    });

    Route::middleware('ommicom.key:render')->group(function (): void {
        Route::middleware(CacheResponse::class)->group(function (): void {
            Route::post('renders', [RenderController::class, 'store'])->name('renders.store');
            Route::post('audits', [AuditController::class, 'store'])->name('audits.store');
        });
        Route::post('inbox-previews', [InboxPreviewController::class, 'store'])->name('inbox-previews.store');
    });

    Route::middleware('ommicom.key:templates:read')->group(function (): void {
        Route::get('templates', [TemplateController::class, 'index'])->name('templates.index');
        Route::get('templates/{template}', [TemplateController::class, 'show'])->name('templates.show');
        Route::get('brand', [BrandController::class, 'show'])->name('brand.show');
    });

    Route::middleware('ommicom.key:templates:write')->group(function (): void {
        Route::post('templates', [TemplateController::class, 'store'])->name('templates.store');
        Route::patch('templates/{template}', [TemplateController::class, 'update'])->name('templates.update');
        Route::post('templates/{template}/duplicates', [TemplateController::class, 'duplicate'])->name('templates.duplicate');
        Route::delete('templates/{template}', [TemplateController::class, 'destroy'])->name('templates.destroy');
        Route::put('brand', [BrandController::class, 'update'])->name('brand.update');
    });

    Route::middleware('ommicom.key:send')->group(function (): void {
        Route::get('sends', [SendController::class, 'show'])->name('sends.show');
        Route::post('sends', [SendController::class, 'store'])->name('sends.store');
    });

    Route::middleware('ommicom.key:admin')->group(function (): void {
        Route::get('keys', [KeyController::class, 'index'])->name('keys.index');
        Route::post('keys', [KeyController::class, 'store'])->name('keys.store');
        Route::delete('keys/{key}', [KeyController::class, 'destroy'])->name('keys.destroy');
        Route::get('webhooks', [WebhookController::class, 'index'])->name('webhooks.index');
        Route::post('webhooks', [WebhookController::class, 'store'])->name('webhooks.store');
        Route::delete('webhooks/{webhook}', [WebhookController::class, 'destroy'])->name('webhooks.destroy');
        Route::post('webhooks/{webhook}/tests', [WebhookController::class, 'test'])->name('webhooks.test');
    });
});
