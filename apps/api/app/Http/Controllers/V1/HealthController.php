<?php

declare(strict_types=1);

namespace Ommicom\Api\Http\Controllers\V1;

use Illuminate\Http\JsonResponse;

final class HealthController
{
    public function __invoke(): JsonResponse
    {
        return response()->json(['status' => 'ok', 'version' => 'v1']);
    }
}
