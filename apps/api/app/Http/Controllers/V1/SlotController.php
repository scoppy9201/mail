<?php

declare(strict_types=1);

namespace Ommicom\Api\Http\Controllers\V1;

use Illuminate\Http\JsonResponse;
use Ommicom\MailBuilder\Schema\SlotSchemaRegistry;

/** The block types (slots) and their fields. */
final class SlotController
{
    public function index(): JsonResponse
    {
        return response()->json(SlotSchemaRegistry::toArray());
    }
}
