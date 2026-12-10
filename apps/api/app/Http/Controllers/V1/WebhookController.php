<?php

declare(strict_types=1);

namespace Ommicom\Api\Http\Controllers\V1;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Str;
use InvalidArgumentException;
use Ommicom\Api\Webhooks\WebhookDispatcher;
use Ommicom\Api\Webhooks\WebhookStore;

/** Webhook endpoints, their recent deliveries, and a test ping. The secret is shown once, when it is created. */
final class WebhookController
{
    public function __construct(private readonly WebhookStore $store) {}

    public function index(): JsonResponse
    {
        return response()->json(['data' => $this->store->all(), 'events' => WebhookStore::EVENTS, 'deliveries' => $this->store->deliveries()]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate(['url' => ['required', 'string', 'max:2000'], 'events' => ['sometimes', 'array'], 'events.*' => ['string']]);

        try {
            $hook = $this->store->create($data['url'], array_values($data['events'] ?? ['*']));
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage(), 'errors' => ['url' => [$e->getMessage()]]], 422);
        }

        return response()->json(['data' => $hook], 201);
    }

    public function destroy(string $webhook): Response
    {
        abort_unless($this->store->delete($webhook), 404, 'Webhook not found.');

        return response()->noContent();
    }

    /** Send a `ping` event now and answer with how it went. */
    public function test(string $webhook, WebhookDispatcher $dispatcher): JsonResponse
    {
        $hook = collect($this->store->endpoints())->firstWhere('id', $webhook) ?? abort(404, 'Webhook not found.');
        $delivery = $dispatcher->deliver($hook, ['id' => 'evt_'.Str::lower(Str::random(16)), 'event' => 'ping', 'created_at' => now()->toIso8601String(), 'data' => []]);

        return response()->json(['data' => $delivery], $delivery['ok'] ? 200 : 502);
    }
}
