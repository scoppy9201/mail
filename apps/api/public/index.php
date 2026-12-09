<?php

declare(strict_types=1);

use Illuminate\Http\Request;

require dirname(__DIR__, 3).'/vendor/autoload.php';

$app = require dirname(__DIR__).'/bootstrap/app.php';

$app->handleRequest(Request::capture());
