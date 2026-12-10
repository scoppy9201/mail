<?php

declare(strict_types=1);

namespace Ommicom\Api\Http\Controllers\V1;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Ommicom\Api\Brand\BrandStore;
use Ommicom\Api\Webhooks\WebhookDispatcher;
use Ommicom\MailBuilder\Brand\BrandKit;

/** The brand kit: colours, font, logo and company details applied to every email. */
final class BrandController
{
    public function show(BrandStore $store): JsonResponse
    {
        return response()->json(['brand' => self::json($store->get())]);
    }

    public function update(Request $request, BrandStore $store, WebhookDispatcher $webhooks): JsonResponse
    {
        $request->validate([
            'name' => ['nullable', 'string', 'max:120'],
            'theme' => ['nullable', 'array'],
            'theme.*' => ['nullable', 'string', 'max:300'],
            'company' => ['nullable', 'array'],
            'company.*' => ['nullable', 'string', 'max:300'],
            'logo_url' => ['nullable', 'string', 'max:2000'],
        ]);

        $brand = self::json($store->save(BrandKit::fromArray($request->all())));
        $webhooks->dispatch('brand.updated', ['brand' => $brand]);

        return response()->json(['brand' => $brand]);
    }

    /** `theme` and `company` stay JSON objects even when empty. */
    private static function json(BrandKit $brand): array
    {
        $out = $brand->toArray();
        $out['theme'] = (object) ($out['theme'] ?? []);
        $out['company'] = (object) ($out['company'] ?? []);

        return $out;
    }
}
