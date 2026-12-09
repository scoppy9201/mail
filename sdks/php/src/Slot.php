<?php

declare(strict_types=1);

namespace Ommicom\MailClient;

/** Helpers that build slot arrays: `Slot::hero(['title' => 'Hi'])`. */
final class Slot
{
    public static function header(array $data): array
    {
        return ['type' => 'header', 'data' => $data];
    }

    public static function hero(array $data): array
    {
        return ['type' => 'hero', 'data' => $data];
    }

    public static function text(string $html, array $data = []): array
    {
        return ['type' => 'body_text', 'data' => [...$data, 'content' => $html]];
    }

    public static function button(string $text, string $url, array $data = []): array
    {
        return ['type' => 'button', 'data' => [...$data, 'text' => $text, 'url' => $url]];
    }

    public static function features(array $data): array
    {
        return ['type' => 'features', 'data' => $data];
    }

    public static function divider(array $data = []): array
    {
        return ['type' => 'divider', 'data' => $data];
    }

    public static function footer(array $data): array
    {
        return ['type' => 'footer', 'data' => $data];
    }
}
