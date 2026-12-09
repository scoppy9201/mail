<?php

declare(strict_types=1);

namespace Ommicom\MailBuilder\Tests\Support;

use Ommicom\MailBuilder\Schema\ProvidesPlainText;

class PlainTextSpotlightSlot extends SpotlightSlot implements ProvidesPlainText
{
    public function key(): string
    {
        return 'plain_spotlight';
    }

    public function plainText(array $data): string
    {
        return 'SPOTLIGHT: '.($data['headline'] ?? '');
    }
}
