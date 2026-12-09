<?php

declare(strict_types=1);

namespace Ommicom\Api\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Refuses bodies over OMMICOM_MAX_BODY_KB (default 512 KB) before any parsing, so one huge request cannot tie up the process. */
final class LimitRequestSize
{
    public function handle(Request $request, Closure $next): Response
    {
        $limit = (int) env('OMMICOM_MAX_BODY_KB', 512) * 1024;
        $length = (int) $request->server('CONTENT_LENGTH', 0);

        if ($limit > 0 && ($length > $limit || strlen((string) $request->getContent()) > $limit)) {
            return response()->json(['message' => 'The request body is too large.'], 413);
        }

        return $next($request);
    }
}
