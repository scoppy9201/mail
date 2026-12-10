<?php

declare(strict_types=1);

namespace Ommicom\Api\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Ommicom\Api\Brand\BrandStore;
use Symfony\Component\HttpFoundation\Response;

/**
 * Caches deterministic responses (schema, previews, renders, audits) on disk, keyed by the method, path, query and body.
 * The editor sends the same document again on undo, redo and device switches; those answers then cost one file read.
 *
 * Bounded: at most OMMICOM_CACHE_ENTRIES files (default 400), oldest removed first. OMMICOM_CACHE_ENTRIES=0 turns it off.
 * Responses also carry an ETag, so a browser that already has the answer gets 304 with no body.
 */
final class CacheResponse
{
    public function handle(Request $request, Closure $next): Response
    {
        $limit = (int) env('OMMICOM_CACHE_ENTRIES', 400);

        if ($limit <= 0) {
            return $next($request);
        }

        // The brand version is part of the key: saving the brand kit changes every render that uses it.
        $brand = app(BrandStore::class)->version();
        $key = hash('xxh128', $request->method().' '.$request->path().'?'.$request->getQueryString().' '.$request->header('Authorization').' '.$brand.' '.$request->getContent());
        $directory = storage_path('framework/cache/responses');
        $file = $directory.'/'.$key.'.json';
        $etag = '"'.$key.'"';

        if (is_file($file)) {
            @touch($file);
            $cached = json_decode((string) @file_get_contents($file), true);

            if (is_array($cached)) {
                return $this->withValidators(response((string) $cached['body'], (int) $cached['status'], ['Content-Type' => (string) $cached['type'], 'X-Cache' => 'HIT']), $request, $etag);
            }
        }

        $response = $next($request);

        if ($response->getStatusCode() === 200 && ! $response->headers->has('Set-Cookie')) {
            is_dir($directory) || @mkdir($directory, 0775, true);
            $payload = json_encode(['status' => 200, 'type' => $response->headers->get('Content-Type'), 'body' => $response->getContent()], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

            if ($payload !== false) {
                @file_put_contents($file, $payload, LOCK_EX);
            }

            // Prune now and then rather than on every write: a glob of a few hundred files costs well under a millisecond.
            if (random_int(1, 25) === 1) {
                $this->prune($directory, $limit);
            }

            $response->headers->set('X-Cache', 'MISS');
        }

        return $this->withValidators($response, $request, $etag);
    }

    private function withValidators(Response $response, Request $request, string $etag): Response
    {
        $response->headers->set('ETag', $etag);
        $response->headers->set('Cache-Control', $request->isMethod('GET') ? 'public, max-age=300' : 'no-store');

        if ($request->isMethod('GET') && $request->headers->get('If-None-Match') === $etag) {
            $response->setNotModified();
        }

        return $response;
    }

    private function prune(string $directory, int $limit): void
    {
        $files = glob($directory.'/*.json') ?: [];

        if (count($files) <= $limit) {
            return;
        }

        usort($files, fn (string $a, string $b): int => (int) @filemtime($a) <=> (int) @filemtime($b));

        foreach (array_slice($files, 0, count($files) - $limit) as $old) {
            @unlink($old);
        }
    }
}
