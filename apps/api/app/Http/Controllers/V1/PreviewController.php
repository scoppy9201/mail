<?php

declare(strict_types=1);

namespace Ommicom\Api\Http\Controllers\V1;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Ommicom\MailBuilder\Editor\PreviewRenderer;

/** Editor preview: the email with slot markers, for the editor's sandboxed iframe only. Never send it. */
final class PreviewController
{
    public function store(Request $request, PreviewRenderer $renderer): JsonResponse
    {
        return response()->json(['html' => $renderer->render($request->all())]);
    }
}
