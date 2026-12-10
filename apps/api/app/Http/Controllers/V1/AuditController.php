<?php

declare(strict_types=1);

namespace Ommicom\Api\Http\Controllers\V1;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Ommicom\MailBuilder\Audit\EmailPreFlightAuditor;
use Ommicom\MailBuilder\Editor\PreviewRenderer;
use Ommicom\MailBuilder\Support\SafeColor;

/** Pre-send audit report: accessibility, size, links, dark mode and client support. */
final class AuditController
{
    public function store(Request $request, PreviewRenderer $renderer, EmailPreFlightAuditor $auditor): JsonResponse
    {
        $html = $renderer->render($request->except('options'), editorMarkers: false);

        return response()->json($auditor->audit($html, [
            'subject' => $request->input('subject'),
            'theme' => SafeColor::theme((array) $request->input('theme', [])),
            'check_authentication' => false,
            ...(is_array($request->input('context')) ? ['context' => $request->input('context')] : []),
        ])->toArray());
    }
}
