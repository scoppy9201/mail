<?php

declare(strict_types=1);

namespace Ommicom\MailClient;

/** Any non-2xx response. `errors` holds field errors such as `slots.0.type`. */
final class OmmicomException extends \RuntimeException
{
    /** @param  array<string, list<string>>  $errors */
    public function __construct(string $message, public readonly int $status, public readonly array $errors = [])
    {
        parent::__construct($message, $status);
    }
}
