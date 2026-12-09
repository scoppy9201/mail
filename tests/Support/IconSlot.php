<?php

declare(strict_types=1);

namespace Ommicom\MailBuilder\Tests\Support;

use Ommicom\MailBuilder\Schema\FieldType;
use Ommicom\MailBuilder\Schema\SlotField;
use Ommicom\MailBuilder\Schema\SlotSchema;

class IconSlot extends SpotlightSlot
{
    public function __construct(private readonly string $slotKey, private readonly string $icon) {}

    public function key(): string
    {
        return $this->slotKey;
    }

    public function schema(): SlotSchema
    {
        return new SlotSchema($this, $this->icon, [
            new SlotField('headline', FieldType::Text, 'Headline'),
        ]);
    }
}
