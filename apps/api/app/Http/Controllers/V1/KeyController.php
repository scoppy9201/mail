<?php

declare(strict_types=1);

namespace Ommicom\Api\Http\Controllers\V1;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use InvalidArgumentException;
use Ommicom\Api\Auth\ApiKeyStore;

/** API keys with scopes. A new key is shown once, in the answer to its creation. */
final class KeyController
{
    public function __construct(private readonly ApiKeyStore $keys) {}

    public function index(): JsonResponse
    {
        return response()->json(['data' => $this->keys->all(), 'scopes' => ApiKeyStore::SCOPES]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate(['name' => ['required', 'string', 'max:80'], 'scopes' => ['required', 'array', 'min:1'], 'scopes.*' => ['string']]);

        try {
            $created = $this->keys->create($data['name'], array_values($data['scopes']));
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage(), 'errors' => ['scopes' => [$e->getMessage()]]], 422);
        }

        return response()->json(['data' => $created['record'], 'key' => $created['key']], 201);
    }

    public function destroy(string $key): Response
    {
        abort_unless($this->keys->delete($key), 404, 'API key not found.');

        return response()->noContent();
    }
}
