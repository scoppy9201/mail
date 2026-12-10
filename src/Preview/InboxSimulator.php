<?php

declare(strict_types=1);

namespace Ommicom\MailBuilder\Preview;

use Ommicom\MailBuilder\Audit\DarkModeSimulator;

/**
 * How an email looks in the main mail apps, worked out locally: each client's known CSS limits are applied to the HTML
 * (properties it drops, Gmail's clipping, dark-mode recolouring), with a note for each change. It is an approximation,
 * not a screenshot service, so it runs offline and in milliseconds.
 */
final class InboxSimulator
{
    /** Gmail hides everything after this many bytes behind "[Message clipped]". */
    public const GMAIL_CLIP_BYTES = 102_400;

    /**
     * @var array<string, array{name: string, engine: string, width: int, drops: list<string>, strip_style: bool, dark: bool, note: string}>
     */
    private const CLIENTS = [
        'apple_mail' => [
            'name' => 'Apple Mail',
            'engine' => 'WebKit',
            'width' => 680,
            'drops' => [],
            'strip_style' => false,
            'dark' => false,
            'note' => 'Supports almost all email CSS.',
        ],
        'gmail_web' => [
            'name' => 'Gmail (web)',
            'engine' => 'Gmail',
            'width' => 680,
            'drops' => ['position', 'float', 'filter', 'box-shadow', 'text-shadow', 'transform', 'animation', 'transition'],
            'strip_style' => false,
            'dark' => false,
            'note' => 'Drops positioning and effects; clips emails over 102 KB.',
        ],
        'gmail_app' => [
            'name' => 'Gmail app (non-Google account)',
            'engine' => 'Gmail',
            'width' => 375,
            'drops' => ['position', 'float', 'filter', 'box-shadow', 'text-shadow', 'transform', 'animation', 'transition'],
            'strip_style' => true,
            'dark' => false,
            'note' => 'Ignores the <style> block, so only inline styles count: no media queries.',
        ],
        'outlook_windows' => [
            'name' => 'Outlook for Windows',
            'engine' => 'Microsoft Word',
            'width' => 680,
            'drops' => ['border-radius', 'background-image', 'box-shadow', 'text-shadow', 'max-width', 'min-width', 'max-height', 'position', 'float', 'opacity', 'filter', 'transform', 'animation', 'transition', 'object-fit', 'gap'],
            'strip_style' => false,
            'dark' => false,
            'note' => 'Renders with Word: no rounded corners, background images, max-width or shadows.',
        ],
        'outlook_dark' => [
            'name' => 'Outlook (dark mode)',
            'engine' => 'Outlook',
            'width' => 680,
            'drops' => [],
            'strip_style' => false,
            'dark' => true,
            'note' => 'Recolours light backgrounds and dark text.',
        ],
        'iphone' => [
            'name' => 'iPhone Mail',
            'engine' => 'WebKit',
            'width' => 375,
            'drops' => [],
            'strip_style' => false,
            'dark' => false,
            'note' => 'Narrow screen: the mobile layout.',
        ],
    ];

    /** @return list<string> */
    public static function clients(): array
    {
        return array_keys(self::CLIENTS);
    }

    /**
     * @param  list<string>|null  $only  client ids, or null for all
     * @return list<array{id: string, name: string, engine: string, width: int, html: string, notes: list<string>}>
     */
    public static function simulate(string $html, ?array $only = null): array
    {
        $out = [];

        foreach (self::CLIENTS as $id => $client) {
            if ($only !== null && ! in_array($id, $only, true)) {
                continue;
            }

            $out[] = ['id' => $id, ...self::one($html, $client)];
        }

        return $out;
    }

    /**
     * @param  array{name: string, engine: string, width: int, drops: list<string>, strip_style: bool, dark: bool, note: string}  $client
     * @return array{name: string, engine: string, width: int, html: string, notes: list<string>}
     */
    private static function one(string $html, array $client): array
    {
        $notes = [$client['note']];

        if ($client['strip_style']) {
            $count = 0;
            $html = (string) preg_replace('/<style\b[^>]*>.*?<\/style>/is', '', $html, -1, $count);

            if ($count > 0) {
                $notes[] = "Removed {$count} <style> block(s).";
            }
        }

        if ($client['drops'] !== []) {
            $dropped = [];
            $html = self::dropProperties($html, $client['drops'], $dropped);

            if ($dropped !== []) {
                ksort($dropped);
                $notes[] = 'Ignored: '.implode(', ', array_map(fn (string $p, int $n): string => "{$p} ({$n}×)", array_keys($dropped), $dropped)).'.';
            }
        }

        if ($client['dark']) {
            $html = self::invert($html);

            foreach (DarkModeSimulator::simulate($html)['warnings'] as $warning) {
                $notes[] = $warning;
            }
        }

        if ($client['engine'] === 'Gmail' && strlen($html) > self::GMAIL_CLIP_BYTES) {
            $html = self::clip($html);
            $notes[] = 'Clipped: the email is over 102 KB, so Gmail shows "[Message clipped]" and hides the rest, including the unsubscribe link.';
        }

        return ['name' => $client['name'], 'engine' => $client['engine'], 'width' => $client['width'], 'html' => $html, 'notes' => $notes];
    }

    /**
     * Remove the given CSS properties from inline styles and <style> blocks.
     *
     * @param  list<string>  $properties
     * @param  array<string, int>  $dropped  property => times removed
     */
    private static function dropProperties(string $html, array $properties, array &$dropped): string
    {
        $names = implode('|', array_map(fn (string $p): string => preg_quote($p, '/'), $properties));
        // A value: url(...), quoted strings and &quot;...&quot; whole, anything else up to `;` or `}`.
        $value = '(?:url\([^)]*\)|&quot;.*?&quot;|"[^"]*"|\'[^\']*\'|[^;"\'}])*';
        // A declaration: the property at the start of the list or after `;`/`{` (so never a selector or an @media
        // condition such as `(max-width: 600px)`), its value, and its `;`.
        $declaration = '/(^|[;{])\s*('.$names.')\s*:'.$value.';?/i';
        // Outlook also ignores a background image given in the `background` shorthand.
        $shorthand = in_array('background-image', $properties, true) ? '/(^|[;{])\s*(background)\s*:[^;{}]*url\('.$value.';?/i' : null;
        $strip = function (string $css) use ($declaration, $shorthand, &$dropped): string {
            $remove = function (array $m) use (&$dropped): string {
                $name = strtolower($m[2]);
                $dropped[$name] = ($dropped[$name] ?? 0) + 1;

                return $m[1];
            };
            $css = (string) preg_replace_callback($declaration, $remove, $css);

            return $shorthand === null ? $css : (string) preg_replace_callback($shorthand, $remove, $css);
        };

        $html = (string) preg_replace_callback('/(\sstyle\s*=\s*")([^"]*)(")/i', fn (array $m): string => $m[1].$strip($m[2]).$m[3], $html);
        $html = (string) preg_replace_callback("/(\\sstyle\\s*=\\s*')([^']*)(')/i", fn (array $m): string => $m[1].$strip($m[2]).$m[3], $html);

        // In a <style> block, only inside rule bodies `{…}`.
        return (string) preg_replace_callback('/(<style\b[^>]*>)(.*?)(<\/style>)/is', fn (array $m): string => $m[1].(string) preg_replace_callback('/\{([^{}]*)\}/', fn (array $b): string => '{'.$strip($b[1]).'}', $m[2]).$m[3], $html);
    }

    /** Outlook's full inversion: light colours become dark and the other way round, photos and logos keep theirs. */
    private static function invert(string $html): string
    {
        $style = '<style>html{filter:invert(1) hue-rotate(180deg);background:#fff}img,video,[style*="background-image"]{filter:invert(1) hue-rotate(180deg)}</style>';

        return preg_match('/<\/head>/i', $html) === 1 ? (string) preg_replace('/<\/head>/i', $style.'</head>', $html, 1) : $style.$html;
    }

    /** Cut the HTML at Gmail's limit, at a tag boundary, and add Gmail's notice. */
    private static function clip(string $html): string
    {
        $cut = strrpos(substr($html, 0, self::GMAIL_CLIP_BYTES), '<');
        $head = substr($html, 0, $cut === false ? self::GMAIL_CLIP_BYTES : $cut);

        return $head.'<div style="font:13px Arial,sans-serif;color:#5f6368;padding:12px 16px">[Message clipped]&nbsp;&nbsp;<u>View entire message</u></div></body></html>';
    }
}
