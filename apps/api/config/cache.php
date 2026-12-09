<?php

declare(strict_types=1);

// Merged over Laravel's defaults. The file store keeps rate-limit counters and needs no database or Redis.
return [
    'default' => env('CACHE_STORE', 'file'),
];
