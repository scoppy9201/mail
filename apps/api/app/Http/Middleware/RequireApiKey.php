<?php

declare(strict_types=1);

namespace Ommicom\Api\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** When OMMICOM_API_KEY is set, the request must send `Authorization: Bearer <key>`. */
final class RequireApiKey
{
    public function handle(Request $request, Closure $next): Response
    {
        $key = (string) env('OMMICOM_API_KEY', '');

        if ($key !== '' && ! hash_equals($key, (string) $request->bearerToken())) {
            return response()->json(['message' => 'Missing or wrong API key.'], 401);
        }

        return $next($request);
    }
}
