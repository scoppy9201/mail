<?php

declare(strict_types=1);

namespace Ommicom\MailBuilder\Tests\Support;

use Ommicom\MailBuilder\Schema\FieldType;
use Ommicom\MailBuilder\Schema\SlotField;
use Ommicom\MailBuilder\Schema\SlotSchema;

class LinkSlot extends SpotlightSlot
{
    public function key(): string
    {
        return 'link_card';
    }

    public function view(): string
    {
        return 'test-slots::link-card';
    }

    public function schema(): SlotSchema
    {
        return new SlotSchema($this, 'star', [
            new SlotField('target_url', FieldType::Url, 'Target'),
            new SlotField('accent', FieldType::Color, 'Accent'),
        ]);
    }
}
