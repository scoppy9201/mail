<?php

declare(strict_types=1);

namespace Ommicom\Api\Http\Controllers\V1;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Ommicom\Api\Sending\TestSender;
use Ommicom\Api\Templates\TemplateStore;
use Ommicom\MailBuilder\Editor\PreviewRenderer;
use Ommicom\MailBuilder\MailBuilder;
use Throwable;

/**
 * Test sends: render a document (or a saved template, by `template_id`) for an optional `context` and send it to up to
 * five addresses. For real campaigns use your own sending service with `/renders`.
 */
final class SendController
{
    public function show(TestSender $sender): JsonResponse
    {
        return response()->json(['transport' => $sender->transport(), 'from' => $sender->from(), 'ready' => $sender->missing() === [], 'missing' => $sender->missing()]);
    }

    public function store(Request $request, PreviewRenderer $renderer, TestSender $sender, TemplateStore $templates): JsonResponse
    {
        $data = $request->validate([
            'to' => ['required', 'array', 'min:1', 'max:5'],
            // A plain address only: no quoted parts, commas or semicolons that could hide more recipients.
            'to.*' => ['required', 'email:rfc,strict', 'max:254', 'not_regex:/[",;<>\\s]/'],
            'template_id' => ['sometimes', 'string', 'max:80'],
            'document' => ['sometimes', 'array'],
            'context' => ['sometimes', 'nullable', 'array'],
            'subject' => ['sometimes', 'nullable', 'string', 'max:300'],
        ]);

        $document = isset($data['template_id'])
            ? (($templates->find($data['template_id']) ?? abort(404, 'Template not found.'))['document'] ?? [])
            : ($data['document'] ?? $request->except(['to', 'template_id', 'context', 'subject']));

        if (! is_array($document) || ! is_array($document['slots'] ?? null)) {
            return response()->json(['message' => 'Send a document with slots, or a template_id.', 'errors' => ['document' => ['Missing slots.']]], 422);
        }

        $context = $data['context'] ?? null;
        $payload = [...$document, ...($context ? ['context' => $context] : []), ...($request->has('brand') ? ['brand' => $request->input('brand')] : [])];
        $html = $renderer->render($payload, editorMarkers: false);
        $subject = MailBuilder::interpolate((string) ($data['subject'] ?? $document['subject'] ?? 'Test email'), $context ?? []);
        $subject = trim(preg_replace('/\s+/', ' ', strip_tags(html_entity_decode($subject, ENT_QUOTES | ENT_HTML5))) ?? '');

        try {
            $result = $sender->send(array_values($data['to']), '[Test] '.($subject === '' ? 'Test email' : $subject), $html, MailBuilder::plainText($document['slots']));
        } catch (Throwable $e) {
            return response()->json(['message' => 'The test email was not sent: '.$e->getMessage()], 502);
        }

        return response()->json(['data' => [...$result, 'to' => array_values($data['to'])]], 202);
    }
}
