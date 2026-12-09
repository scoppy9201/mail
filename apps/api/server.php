<?php

declare(strict_types=1);

/*
| Router for PHP's built-in server (bin/ommicom). Website files under /assets are sent straight from apps/web/dist
| without booting Laravel: a precompressed .gz copy when the browser accepts gzip, and 304 when it already has the file.
| Everything else goes to Laravel.
*/

$path = rawurldecode((string) parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH));
$types = [
    'js' => 'text/javascript; charset=utf-8', 'css' => 'text/css; charset=utf-8', 'png' => 'image/png', 'svg' => 'image/svg+xml',
    'woff2' => 'font/woff2', 'webmanifest' => 'application/manifest+json', 'json' => 'application/json',
];
$dist = dirname(__DIR__).'/web/dist';
$file = null;

if (preg_match('#^/assets/([\w.-]+)$#', $path, $match) === 1) {
    $file = $dist.'/assets/'.$match[1];
} elseif (in_array($path, ['/sw.js', '/manifest.webmanifest', '/embed.js'], true)) {
    $file = $dist.$path;
}

if ($file !== null && is_file($file) && isset($types[pathinfo($file, PATHINFO_EXTENSION)])) {
    $etag = '"'.dechex((int) filemtime($file)).'-'.dechex((int) filesize($file)).'"';

    header('Content-Type: '.$types[pathinfo($file, PATHINFO_EXTENSION)]);
    header('ETag: '.$etag);
    header('Vary: Accept-Encoding');
    // The service worker must be re-checked on every visit; the rest may be reused for a day, then revalidated.
    header('Cache-Control: '.(str_ends_with($file, 'sw.js') ? 'no-cache' : 'public, max-age=86400'));

    if (($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === $etag) {
        http_response_code(304);

        return true;
    }

    if (is_file($file.'.gz') && str_contains($_SERVER['HTTP_ACCEPT_ENCODING'] ?? '', 'gzip')) {
        header('Content-Encoding: gzip');
        $file .= '.gz';
    }

    header('Content-Length: '.filesize($file));
    readfile($file);

    return true;
}

require __DIR__.'/public/index.php';
