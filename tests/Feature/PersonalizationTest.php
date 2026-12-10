<?php

declare(strict_types=1);

namespace Ommicom\MailBuilder\Tests\Feature;

use Illuminate\Validation\ValidationException;
use Ommicom\MailBuilder\Audit\EmailPreFlightAuditor;
use Ommicom\MailBuilder\Data\EmailSlot;
use Ommicom\MailBuilder\Editor\PreviewRenderer;
use Ommicom\MailBuilder\MergeTags\MergeTagInterpolator;
use Ommicom\MailBuilder\Tests\TestCase;
use PHPUnit\Framework\Attributes\DataProvider;

/** 1.3: preview as a contact, repeating blocks, visibility operators, fallbacks and the missing-values check. */
class PersonalizationTest extends TestCase
{
    /** @return array<string, mixed> */
    private function cart(): array
    {
        return [
            'subject' => 'Your cart, {{ contact.first_name | "friend" }}',
            'slots' => [
                ['type' => 'body_text', 'data' => ['content' => '<p>Hi {{ contact.first_name | "there" }},</p>']],
                [
                    'type' => 'body_text',
                    'data' => ['content' => '<p>{{ loop.number }}. {{ product.name }} × {{ product.qty }}{% if loop.last %} (last){% endif %}</p>'],
                    'repeat' => ['each' => 'cart.items', 'as' => 'product'],
                ],
                [
                    'type' => 'body_text',
                    'data' => ['content' => '<p>Pro perks inside</p>'],
                    'visibility' => ['field' => 'contact.plan', 'operator' => 'equals', 'value' => 'pro'],
                ],
            ],
        ];
    }

    private function render(array $context): string
    {
        return app(PreviewRenderer::class)->render([...$this->cart(), 'context' => $context], editorMarkers: false);
    }

    public function test_one_template_renders_differently_for_three_contacts(): void
    {
        $alex = $this->render([
            'contact' => ['first_name' => 'Alex', 'plan' => 'pro'],
            'cart' => ['items' => [['name' => 'Beans', 'qty' => 2], ['name' => 'Mug', 'qty' => 1]]],
        ]);
        $sam = $this->render([
            'contact' => ['first_name' => 'Sam', 'plan' => 'free'],
            'cart' => ['items' => [['name' => 'Filter', 'qty' => 3]]],
        ]);
        $nobody = $this->render(['contact' => ['plan' => 'free'], 'cart' => ['items' => []]]);

        $this->assertStringContainsString('Hi Alex,', $alex);
        $this->assertStringContainsString('1. Beans × 2', $alex);
        $this->assertStringContainsString('2. Mug × 1 (last)', $alex);
        $this->assertStringContainsString('Pro perks inside', $alex);
        $this->assertStringContainsString('<title>Your cart, Alex</title>', $alex);

        $this->assertStringContainsString('Hi Sam,', $sam);
        $this->assertStringContainsString('1. Filter × 3 (last)', $sam);
        $this->assertStringNotContainsString('Beans', $sam);
        $this->assertStringNotContainsString('Pro perks inside', $sam);

        $this->assertStringContainsString('Hi there,', $nobody);
        $this->assertStringNotContainsString('product.name', $nobody);
        $this->assertStringContainsString('<title>Your cart, friend</title>', $nobody);
    }

    public function test_without_a_contact_the_template_shows_its_tags_once(): void
    {
        $html = app(PreviewRenderer::class)->render($this->cart(), editorMarkers: true);

        $this->assertSame(1, substr_count($html, '{{ product.name }}'));
        $this->assertStringContainsString('Pro perks inside', $html);
        $this->assertStringContainsString('data-ommicom-slot="1"', $html);
    }

    public function test_list_data_is_escaped_and_cannot_add_merge_tags(): void
    {
        $html = $this->render([
            'contact' => ['first_name' => 'Alex', 'secret' => 'TOP-SECRET'],
            'cart' => ['items' => [['name' => '<script>x</script>{{ contact.secret }}{% if contact.first_name %}leak{% endif %}', 'qty' => 1]]],
        ]);

        $this->assertStringNotContainsString('<script>x', $html);
        $this->assertStringNotContainsString('TOP-SECRET', $html);
        $this->assertStringNotContainsString('{{ contact.secret', $html);
        $this->assertStringNotContainsString('{% if', $html);
        $this->assertStringContainsString("{\u{200B}{\u{200B} contact.secret }}", $html);
        $this->assertStringContainsString('&lt;script&gt;', $html);
    }

    public function test_two_list_fields_cannot_be_joined_into_a_tag(): void
    {
        $html = app(PreviewRenderer::class)->render([
            'slots' => [['type' => 'body_text', 'data' => ['content' => '<p>[{{ item.a }}{{ item.b }}]</p><p><a href="{{ item.url }}">x</a></p>'], 'repeat' => ['each' => 'items']]],
            'context' => ['secret' => 'TOP-SECRET', 'items' => [
                ['a' => '{', 'b' => '{ secret }}', 'url' => 'javascript:alert(1)'],
                ['a' => '{', 'b' => '% if secret %}YES', 'url' => 'https://ok.test'],
            ]],
        ], editorMarkers: false);

        $this->assertStringNotContainsString('TOP-SECRET', $html);
        $this->assertStringContainsString('% if secret %}YES]', $html);
        $this->assertStringNotContainsString('javascript:', $html);
        $this->assertStringContainsString('https://ok.test', $html);
    }

    public function test_filters_and_conditions_in_a_repeat_see_the_raw_value(): void
    {
        $html = app(PreviewRenderer::class)->render([
            'slots' => [['type' => 'body_text', 'data' => ['content' => '<p>{{ item.n | truncate(3) }}|{{ item.n | upper }}</p>'], 'repeat' => ['each' => 'items']]],
            'context' => ['items' => [['n' => 'a&b&c']]],
        ], editorMarkers: false);

        $this->assertStringContainsString('a&amp;b...|A&amp;B&amp;C', $html);
    }

    public function test_loop_is_reserved(): void
    {
        $slot = EmailSlot::fromArray(['type' => 'divider', 'repeat' => ['each' => 'items', 'as' => 'loop']]);

        $this->assertSame('item', $slot->repeatRule()['as']);
    }

    public function test_repeats_are_capped(): void
    {
        config()->set('mail-builder.max_repeat_items', 3);
        $items = array_map(fn (int $i): array => ['name' => "Item {$i}", 'qty' => 1], range(1, 10));

        $html = $this->render(['contact' => [], 'cart' => ['items' => $items]]);

        $this->assertStringContainsString('Item 3', $html);
        $this->assertStringNotContainsString('Item 4', $html);
    }

    public function test_huge_repeats_hit_the_document_limit(): void
    {
        config()->set('mail-builder.max_document_bytes', 20000);
        config()->set('mail-builder.max_repeat_items', 500);
        $items = array_map(fn (int $i): array => ['name' => str_repeat('x', 200), 'qty' => $i], range(1, 500));

        $this->expectException(ValidationException::class);
        $this->expectExceptionMessage('byte limit');
        app(PreviewRenderer::class)->render([
            'slots' => [['type' => 'body_text', 'data' => ['content' => '<p>{{ item.name }}</p>'], 'repeat' => ['each' => 'items']]],
            'context' => ['items' => $items],
        ], editorMarkers: false);
    }

    public function test_a_malformed_repeat_is_ignored(): void
    {
        $slot = EmailSlot::fromArray(['type' => 'divider', 'repeat' => ['each' => '../etc', 'as' => '1bad']]);
        $this->assertNull($slot->repeatRule());

        $slot = EmailSlot::fromArray(['type' => 'divider', 'repeat' => ['each' => 'cart.items', 'as' => '1bad']]);
        $this->assertSame(['each' => 'cart.items', 'as' => 'item'], $slot->repeatRule());
        $this->assertSame(['each' => 'cart.items', 'as' => '1bad'], $slot->toArray()['repeat']);
    }

    /** @return iterable<string, array{string, mixed, string, bool}> */
    public static function operators(): iterable
    {
        yield 'greater than' => ['greater_than', 12, '10', true];
        yield 'not greater than' => ['greater_than', 9, '10', false];
        yield 'less than' => ['less_than', 3, '10', true];
        yield 'not numeric' => ['less_than', 'abc', '10', false];
        yield 'in list' => ['in', 'Gold', 'silver, gold', true];
        yield 'not in list' => ['in', 'bronze', 'silver,gold', false];
        yield 'list contains' => ['contains', ['news', 'sales'], 'Sales', true];
        yield 'equals scalar' => ['equals', 'pro', 'pro', true];
        yield 'equals array' => ['equals', ['pro'], 'pro', false];
    }

    #[DataProvider('operators')]
    public function test_visibility_operators(string $operator, mixed $actual, string $expected, bool $visible): void
    {
        $slot = EmailSlot::fromArray(['type' => 'divider', 'visibility' => ['field' => 'contact.x', 'operator' => $operator, 'value' => $expected]]);

        $this->assertSame($visible, $slot->matchesContext(['contact' => ['x' => $actual]]));
    }

    public function test_quoted_fallback_shorthand(): void
    {
        $interpolator = new MergeTagInterpolator;

        $this->assertSame('Hi there', $interpolator->interpolate('Hi {{ name | "there" }}', []));
        $this->assertSame('Hi Ada', $interpolator->interpolate("Hi {{ name | 'there' }}", ['name' => 'Ada']));
        $this->assertSame('Hi THERE', $interpolator->interpolate('Hi {{ name | "there" | upper }}', []));
        $this->assertSame('Hi there', $interpolator->interpolate('Hi {{ name | &quot;there&quot; }}', []));
        $this->assertSame('Hi &lt;b&gt;', $interpolator->interpolate('Hi {{ name | &quot;&lt;b&gt;&quot; }}', []));
    }

    public function test_audit_lists_tags_without_a_value(): void
    {
        $document = [
            'subject' => 'Hello',
            'slots' => [['type' => 'body_text', 'data' => ['content' => '<p>{{ contact.first_name }} at {{ contact.company }}, {{ contact.city | "your city" }}. {{unsubscribe_url}}</p>']]],
        ];
        $html = app(PreviewRenderer::class)->render([...$document, 'context' => ['contact' => ['first_name' => 'Ada']]], editorMarkers: false);

        $check = collect(app(EmailPreFlightAuditor::class)->audit($html, ['context' => [], 'check_authentication' => false])->checks)
            ->firstWhere('id', 'merge_tag_values');

        $this->assertSame('warning', $check->status);
        $this->assertStringContainsString('contact.company', $check->message);
        $this->assertStringNotContainsString('first_name', $check->message);
        $this->assertStringNotContainsString('contact.city', $check->message);
        $this->assertStringNotContainsString('unsubscribe_url', $check->message);

        $plain = collect(app(EmailPreFlightAuditor::class)->audit($html, ['check_authentication' => false])->checks)->pluck('id');
        $this->assertNotContains('merge_tag_values', $plain);
    }
}
