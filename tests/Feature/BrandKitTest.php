<?php

declare(strict_types=1);

namespace Ommicom\MailBuilder\Tests\Feature;

use Ommicom\MailBuilder\Brand\BrandKit;
use Ommicom\MailBuilder\Editor\PreviewRenderer;
use Ommicom\MailBuilder\Tests\TestCase;

/** 1.4: one brand kit, applied to every email without overriding what an email sets for itself. */
class BrandKitTest extends TestCase
{
    /** @return array<string, mixed> */
    private function brand(array $overrides = []): array
    {
        return array_replace_recursive([
            'name' => 'Fieldwork',
            'theme' => ['primary_color' => '#ea580c', 'heading_color' => '#7c2d12', 'font_family' => 'Georgia'],
            'company' => ['name' => 'Fieldwork Coffee', 'address' => '12 Trang Tien, Hanoi', 'website' => 'https://fieldwork.test'],
            'logo_url' => 'https://fieldwork.test/logo.png',
        ], $overrides);
    }

    /** @return array<string, mixed> */
    private function document(array $theme = []): array
    {
        return [
            'subject' => 'News from {{ company.name }}',
            'theme' => $theme,
            'slots' => [
                ['type' => 'header', 'data' => ['tagline' => 'Weekly']],
                ['type' => 'body_text', 'data' => ['content' => '<p>Hi {{ contact.first_name | "there" }}, visit {{ company.website }}.{% if contact.vip %} VIP{% endif %}</p>']],
                ['type' => 'button', 'data' => ['text' => 'Shop', 'url' => 'https://fieldwork.test/shop', 'style' => 'primary']],
                ['type' => 'footer', 'data' => ['unsubscribe_url' => '{{unsubscribe_url}}']],
            ],
        ];
    }

    private function render(array $payload): string
    {
        return app(PreviewRenderer::class)->render($payload, editorMarkers: false);
    }

    public function test_the_brand_fills_theme_logo_company_and_its_tags(): void
    {
        $html = $this->render([...$this->document(), 'brand' => $this->brand()]);

        $this->assertStringContainsString('#ea580c', $html);
        $this->assertStringContainsString('Georgia', $html);
        $this->assertStringContainsString('https://fieldwork.test/logo.png', $html);
        $this->assertStringContainsString('<title>News from Fieldwork Coffee</title>', $html);
        $this->assertStringContainsString('visit https://fieldwork.test.', $html);
        $this->assertStringContainsString('12 Trang Tien, Hanoi', $html);
        // Without a recipient, other tags and conditionals stay as written.
        $this->assertMatchesRegularExpression('/{{ contact.first_name \| (&quot;|")there(&quot;|") }}/', $html);
        $this->assertStringContainsString('{% if contact.vip %}', $html);
    }

    public function test_changing_the_brand_once_changes_every_email(): void
    {
        $blue = $this->render([...$this->document(), 'brand' => $this->brand(['theme' => ['primary_color' => '#1d4ed8']])]);
        $orange = $this->render([...$this->document(), 'brand' => $this->brand()]);

        $this->assertStringContainsString('#1d4ed8', $blue);
        $this->assertStringNotContainsString('#1d4ed8', $orange);
    }

    public function test_an_email_keeps_what_it_sets_for_itself(): void
    {
        $payload = $this->document(['primary_color' => '#16a34a']);
        $payload['slots'][0]['data']['logo_url'] = 'https://own.test/logo.png';
        $payload['slots'][3]['data']['company_name'] = 'Own Ltd';

        $html = $this->render([...$payload, 'brand' => $this->brand()]);

        $this->assertStringContainsString('#16a34a', $html);
        $this->assertStringContainsString('https://own.test/logo.png', $html);
        $this->assertStringNotContainsString('https://fieldwork.test/logo.png', $html);
        $this->assertStringContainsString('Own Ltd', $html);
        // Not used where the email has its own, so the heading colour still comes from the brand.
        $this->assertStringContainsString('#7c2d12', $html);
    }

    public function test_a_recipient_overrides_brand_values_and_gets_the_rest(): void
    {
        $html = $this->render([...$this->document(), 'brand' => $this->brand(), 'context' => [
            'contact' => ['first_name' => 'Alex', 'vip' => true],
            'company' => ['website' => 'https://alex.test'],
        ]]);

        $this->assertStringContainsString('Hi Alex, visit https://alex.test. VIP', $html);
        $this->assertStringContainsString('<title>News from Fieldwork Coffee</title>', $html);
    }

    public function test_brand_values_are_escaped_and_cannot_add_tags(): void
    {
        $html = $this->render([...$this->document(), 'brand' => $this->brand(['company' => ['website' => '<b>x</b>{{ contact.secret }}']]), 'context' => ['contact' => ['secret' => 'TOP-SECRET']]]);

        $this->assertStringContainsString('&lt;b&gt;x&lt;/b&gt;', $html);
        $this->assertStringNotContainsString('TOP-SECRET', $html);
    }

    public function test_bad_input_is_dropped(): void
    {
        $brand = BrandKit::fromArray([
            'theme' => ['primary_color' => '#111111', 'evil' => 'x', 'font_family' => ['array']],
            'company' => ['name' => '  Acme  ', 'ceo' => 'nope'],
            'logo_url' => 'javascript:alert(1)',
        ]);

        $this->assertSame(['primary_color' => '#111111'], $brand->theme);
        $this->assertSame(['name' => 'Acme'], $brand->company);
        $this->assertNull($brand->logoUrl);
        $this->assertTrue(BrandKit::fromArray('nope')->isEmpty());
    }

    public function test_the_configured_brand_applies_when_a_request_brings_none(): void
    {
        config()->set('mail-builder.brand', $this->brand());

        $this->assertStringContainsString('Fieldwork Coffee', $this->render($this->document()));

        // A request's own (empty) brand wins over the configured one.
        $this->assertStringNotContainsString('Fieldwork Coffee', $this->render([...$this->document(), 'brand' => []]));
    }
}
