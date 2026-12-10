<?php

declare(strict_types=1);

namespace Ommicom\Api\Http\Controllers\V1;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Ommicom\MailBuilder\Editor\PreviewRenderer;
use Ommicom\MailBuilder\Preview\InboxSimulator;

/** The email as Apple Mail, Gmail, Outlook and phones show it, worked out locally. `clients` limits the list. */
final class InboxPreviewController
{
    public function store(Request $request, PreviewRenderer $renderer): JsonResponse
    {
        $only = $request->validate(['clients' => ['sometimes', 'array'], 'clients.*' => ['string', 'in:'.implode(',', InboxSimulator::clients())]])['clients'] ?? null;
        $html = $renderer->render($request->except('clients'), editorMarkers: false);

        return response()->json(['data' => InboxSimulator::simulate($html, $only === null ? null : array_values($only)), 'size_bytes' => strlen($html)]);
    }
}
