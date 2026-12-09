<?php

declare(strict_types=1);

namespace Ommicom\Api\Http\Controllers\V1;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Ommicom\MailBuilder\Editor\PreviewRenderer;
use Ommicom\MailBuilder\MailBuilder;

/** Final email HTML, ready to send. Pass `options.text: true` for the plain-text part too. */
final class RenderController
{
    public function store(Request $request, PreviewRenderer $renderer): JsonResponse
    {
        $html = $renderer->render($request->except('options'), editorMarkers: false);

        return response()->json([
            'html' => $html,
            'text' => $request->boolean('options.text') ? MailBuilder::plainText((array) $request->input('slots', [])) : null,
        ]);
    }
}
