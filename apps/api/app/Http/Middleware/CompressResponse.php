<?php

declare(strict_types=1);

namespace Ommicom\Api\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Gzips text responses over 1 KB when the client accepts it: the block schema drops from about 46 KB to about 6 KB. */
final class CompressResponse
{
    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        if ($response instanceof BinaryFileResponse || $response instanceof StreamedResponse || ! function_exists('gzencode')) {
            return $response;
        }

        $response->headers->set('Vary', 'Accept-Encoding', false);
        $body = (string) $response->getContent();

        if (strlen($body) < 1024 || $response->headers->has('Content-Encoding') || ! str_contains((string) $request->header('Accept-Encoding'), 'gzip')) {
            return $response;
        }

        $compressed = gzencode($body, 5);

        if ($compressed !== false) {
            $response->setContent($compressed);
            $response->headers->set('Content-Encoding', 'gzip');
            $response->headers->set('Content-Length', (string) strlen($compressed));
        }

        return $response;
    }
}
