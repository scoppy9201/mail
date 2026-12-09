<?php

declare(strict_types=1);

namespace Ommicom\Api\Http\Controllers\V1;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Ommicom\Api\Templates\TemplateStore;

/** Saved templates: list, read, create, update, duplicate and delete. */
final class TemplateController
{
    public function __construct(private readonly TemplateStore $store) {}

    public function index(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->store->all((string) $request->query('q', ''), (string) $request->query('category', ''))]);
    }

    public function show(string $template): JsonResponse
    {
        return response()->json(['data' => $this->findOrFail($template)]);
    }

    public function store(Request $request): JsonResponse
    {
        $template = $this->store->create($this->validated($request, required: true));

        return response()->json(['data' => $template], 201)->header('Location', url('/api/v1/templates/'.$template['id']));
    }

    public function update(Request $request, string $template): JsonResponse
    {
        $found = $this->findOrFail($template);

        return response()->json(['data' => $this->store->update($found, $this->validated($request, required: false))]);
    }

    public function duplicate(Request $request, string $template): JsonResponse
    {
        $found = $this->findOrFail($template);
        $name = $request->validate(['name' => ['nullable', 'string', 'max:120']])['name'] ?? null;

        return response()->json(['data' => $this->store->duplicate($found, $name)], 201);
    }

    public function destroy(string $template): Response
    {
        abort_unless($this->store->delete($template), 404, 'Template not found.');

        return response()->noContent();
    }

    /** @return array<string, mixed> */
    private function findOrFail(string $id): array
    {
        return $this->store->find($id) ?? abort(404, 'Template not found.');
    }

    /**
     * Validated fields, with the document kept whole (subject, preview text, theme and every slot field).
     *
     * @return array<string, mixed>
     */
    private function validated(Request $request, bool $required): array
    {
        $attributes = $request->validate($this->rules($required));

        if ($request->has('document')) {
            $attributes['document'] = (array) $request->input('document');
        }

        return $attributes;
    }

    /** @return array<string, list<string>> */
    private function rules(bool $required): array
    {
        $presence = $required ? 'required' : 'sometimes';

        return [
            'name' => [$presence, 'string', 'max:120'],
            'category' => ['nullable', 'string', 'max:60'],
            'description' => ['nullable', 'string', 'max:500'],
            'document' => [$presence, 'array'],
            'document.slots' => [$presence, 'array', 'max:200'],
            'document.slots.*.type' => ['required', 'string', 'max:60'],
            'document.slots.*.data' => ['sometimes', 'array'],
        ];
    }
}
