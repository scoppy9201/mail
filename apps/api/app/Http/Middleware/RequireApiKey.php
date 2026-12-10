<?php

declare(strict_types=1);

namespace Ommicom\Api\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Ommicom\Api\Auth\ApiKeyStore;
use Symfony\Component\HttpFoundation\Response;

/**
 * `RequireApiKey:scope`. With no OMMICOM_API_KEY and no stored keys the API is open, as on a laptop. Otherwise the request
 * must send `Authorization: Bearer <key>`: OMMICOM_API_KEY may do everything, a stored key only what its scopes allow.
 */
final class RequireApiKey
{
    public function __construct(private readonly ApiKeyStore $keys) {}

    public function handle(Request $request, Closure $next, string $scope = 'render'): Response
    {
        $master = (string) env('OMMICOM_API_KEY', '');
        $token = (string) $request->bearerToken();

        try {
            $open = $master === '' && $this->keys->isEmpty();
        } catch (\RuntimeException) {
            return response()->json(['message' => 'The API keys file cannot be read. Fix or remove storage/app/api-keys.json.'], 503);
        }

        if ($open) {
            // An open server still keeps managing keys and webhooks, and sending through a real mail service, to this
            // machine: anyone else must use a key.
            $risky = $scope === 'admin' || ($scope === 'send' && strtolower((string) env('OMMICOM_MAIL_TRANSPORT', 'outbox')) !== 'outbox');

            if ($risky && ! in_array($request->ip(), ['127.0.0.1', '::1'], true)) {
                return response()->json(['message' => "Create an API key first: \"{$scope}\" is only open to this machine while the server has no keys."], 401);
            }

            return $next($request);
        }

        if ($master !== '' && $token !== '' && hash_equals($master, $token)) {
            return $next($request);
        }

        // Scopes anyone may use without a key, e.g. `templates:write` for an editor embedded on a private network.
        $public = array_filter(array_map('trim', explode(',', (string) env('OMMICOM_PUBLIC_SCOPES', ''))));

        if ($token === '' && ApiKeyStore::allows(['scopes' => array_values($public)], $scope)) {
            return $next($request);
        }

        try {
            $key = $this->keys->find($token);
        } catch (\RuntimeException) {
            return response()->json(['message' => 'The API keys file cannot be read.'], 503);
        }

        if ($key === null) {
            return response()->json(['message' => 'Missing or wrong API key.'], 401);
        }

        if (! ApiKeyStore::allows($key, $scope)) {
            return response()->json(['message' => "This API key does not have the \"{$scope}\" scope."], 403);
        }

        $request->attributes->set('ommicom.key', $key);

        return $next($request);
    }
}
