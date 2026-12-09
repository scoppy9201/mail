<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Route;

/*
| Serves the built website from apps/web/dist, so the download bundle runs as one PHP process with no Node.
| No middleware: these are static files. In development, `npm --prefix apps/web run dev` serves the site instead.
*/

$dist = dirname(base_path()).'/web/dist';

if (! is_file($dist.'/index.html')) {
    return;
}

$types = ['js' => 'text/javascript', 'css' => 'text/css', 'png' => 'image/png', 'svg' => 'image/svg+xml', 'woff2' => 'font/woff2'];

Route::get('assets/{file}', function (string $file) use ($dist, $types) {
    $path = $dist.'/assets/'.$file;
    $type = $types[pathinfo($file, PATHINFO_EXTENSION)] ?? null;
    abort_unless($type !== null && preg_match('/^[\w.-]+$/', $file) === 1 && is_file($path), 404);

    return response()->file($path, ['Content-Type' => $type, 'Cache-Control' => 'public, max-age=3600']);
});

// The embeddable editor: the page loaded in the iframe, and the script host pages include.
// OMMICOM_EMBED_ORIGINS="https://crm.example.com https://admin.example.com" limits which sites may frame the editor.
Route::get('embed', function () use ($dist) {
    $origins = trim((string) env('OMMICOM_EMBED_ORIGINS', ''));
    $headers = ['Content-Type' => 'text/html; charset=utf-8'];

    if ($origins !== '' && $origins !== '*') {
        $headers['Content-Security-Policy'] = "frame-ancestors 'self' ".$origins;
    }

    return response()->file($dist.'/embed.html', $headers);
});
Route::get('embed.js', fn () => response()->file($dist.'/embed.js', ['Content-Type' => 'text/javascript; charset=utf-8', 'Cache-Control' => 'public, max-age=3600', 'Access-Control-Allow-Origin' => '*']));

// Every page of the site is the same index.html; the Vue app picks the page from the URL.
Route::get('{page?}', fn () => response()->file($dist.'/index.html', ['Content-Type' => 'text/html; charset=utf-8']))
    ->where('page', '^(?!api/|up$|embed).*');
