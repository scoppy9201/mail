<?php

declare(strict_types=1);

namespace Ommicom\MailBuilder\Schema;

use Ommicom\MailBuilder\Enums\SlotGroup;

interface CustomSlotType
{
    public function key(): string;

    public function label(): string;

    public function shortLabel(): string;

    public function description(): string;

    public function group(): SlotGroup;

    public function view(): string;

    public function schema(): SlotSchema;
}
