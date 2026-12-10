<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Route;
use Ommicom\Api\Http\Controllers\V1\AuditController;
use Ommicom\Api\Http\Controllers\V1\BrandController;
use Ommicom\Api\Http\Controllers\V1\HealthController;
use Ommicom\Api\Http\Controllers\V1\PreviewController;
use Ommicom\Api\Http\Controllers\V1\RenderController;
use Ommicom\Api\Http\Controllers\V1\SlotController;
use Ommicom\Api\Http\Controllers\V1\TemplateController;
use Ommicom\Api\Http\Middleware\CacheResponse;
use Ommicom\Api\Http\Middleware\RequireApiKey;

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
*/

Route::prefix('v1')->name('v1.')->group(function (): void {
    Route::get('health', HealthController::class)->name('health');

    Route::middleware(CacheResponse::class)->group(function (): void {
        Route::get('slots', [SlotController::class, 'index'])->name('slots.index');
        Route::post('previews', [PreviewController::class, 'store'])->name('previews.store');
    });

    Route::middleware(RequireApiKey::class)->group(function (): void {
        Route::middleware(CacheResponse::class)->group(function (): void {
            Route::post('renders', [RenderController::class, 'store'])->name('renders.store');
            Route::post('audits', [AuditController::class, 'store'])->name('audits.store');
        });

        Route::get('templates', [TemplateController::class, 'index'])->name('templates.index');
        Route::post('templates', [TemplateController::class, 'store'])->name('templates.store');
        Route::get('templates/{template}', [TemplateController::class, 'show'])->name('templates.show');
        Route::patch('templates/{template}', [TemplateController::class, 'update'])->name('templates.update');
        Route::post('templates/{template}/duplicates', [TemplateController::class, 'duplicate'])->name('templates.duplicate');
        Route::delete('templates/{template}', [TemplateController::class, 'destroy'])->name('templates.destroy');

        Route::get('brand', [BrandController::class, 'show'])->name('brand.show');
        Route::put('brand', [BrandController::class, 'update'])->name('brand.update');
    });
});
