<?php

declare(strict_types=1);

namespace Ommicom\MailBuilder\Tests\Feature;

use Illuminate\Support\Facades\Http;
use Ommicom\MailBuilder\Data\EmailDocument;
use Ommicom\MailBuilder\Editor\PreviewRenderer;
use Ommicom\MailBuilder\Enums\SlotType;
use Ommicom\MailBuilder\MailBuilder;
use Ommicom\MailBuilder\Tests\TestCase;

class DynamicFeedRuntimeTest extends TestCase
{
    public function test_dynamic_feed_fetches_runtime_json_items(): void
    {
        Http::fake([
            'https://api.example.com/recommended' => Http::response([
                'items' => [
                    [
                        'title' => 'Fetched Product A',
                        'price' => '$99',
                        'description' => 'Real-time fetched recommendation.',
                        'button_url' => 'https://example.com/product-a',
                    ],
                ],
            ], 200),
        ]);

        $doc = new EmailDocument;
        $doc->append(SlotType::DynamicFeed, [
            'heading' => 'Personalized Picks',
            'feed_url' => 'https://api.example.com/recommended',
            'items' => [],
        ]);

        $html = MailBuilder::compile($doc);

        $this->assertStringContainsString('Personalized Picks', $html);
        $this->assertStringContainsString('Fetched Product A', $html);
        $this->assertStringContainsString('$99', $html);
    }

    public function test_dynamic_feed_falls_back_gracefully_on_network_error(): void
    {
        Http::fake([
            'https://api.example.com/failed' => Http::response(null, 500),
        ]);

        $doc = new EmailDocument;
        $doc->append(SlotType::DynamicFeed, [
            'heading' => 'Fallback Section',
            'feed_url' => 'https://api.example.com/failed',
            'items' => [
                [
                    'title' => 'Fallback Default Item',
                    'price' => '$19',
                    'button_url' => 'https://example.com/fallback',
                ],
            ],
        ]);

        $html = MailBuilder::compile($doc);

        $this->assertStringContainsString('Fallback Section', $html);
        $this->assertStringContainsString('Fallback Default Item', $html);
    }

    public function test_the_editor_preview_does_not_fetch_feeds(): void
    {
        Http::fake(['*' => Http::response(['items' => [['title' => 'Remote Item']]], 200)]);

        $slots = [
            ['type' => 'dynamic_feed', 'data' => ['feed_url' => 'https://api.example.com/feed', 'items' => [['title' => 'Static Item']]]],
            ['type' => 'rss_feed', 'data' => ['feed_url' => 'https://api.example.com/rss', 'items' => [['title' => 'Static Rss']]]],
        ];

        $html = app(PreviewRenderer::class)->render(['slots' => $slots]);

        Http::assertNothingSent();
        $this->assertStringContainsString('Static Item', $html);
        $this->assertStringNotContainsString('Remote Item', $html);
    }

    public function test_a_normal_compile_still_fetches_feeds(): void
    {
        Http::fake(['*' => Http::response(['items' => [['title' => 'Remote Item']]], 200)]);

        $doc = new EmailDocument;
        $doc->append(SlotType::DynamicFeed, ['feed_url' => 'https://api.example.com/feed', 'items' => [['title' => 'Static Item']]]);

        $html = MailBuilder::compile($doc);

        Http::assertSentCount(1);
        $this->assertStringContainsString('Remote Item', $html);
    }
}
