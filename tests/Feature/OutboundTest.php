<?php

declare(strict_types=1);

namespace Ommicom\MailBuilder\Tests\Feature;

use Illuminate\Http\Request;
use Ommicom\Api\Auth\ApiKeyStore;
use Ommicom\Api\Http\Middleware\RequireApiKey;
use Ommicom\Api\Sending\TestSender;
use Ommicom\Api\Webhooks\WebhookDispatcher;
use Ommicom\Api\Webhooks\WebhookStore;
use Ommicom\MailBuilder\MailBuilder;
use Ommicom\MailBuilder\Preview\InboxSimulator;
use Ommicom\MailBuilder\Tests\TestCase;

/** 1.5: inbox previews, scoped API keys, webhooks and test sends. */
class OutboundTest extends TestCase
{
    private string $dir;

    protected function setUp(): void
    {
        parent::setUp();
        // The API app's classes, as apps/api/bootstrap/app.php registers them.
        (require dirname(__DIR__, 2).'/vendor/autoload.php')->addPsr4('Ommicom\\Api\\', dirname(__DIR__, 2).'/apps/api/app/');
        $this->dir = sys_get_temp_dir().'/ommicom-outbound-'.bin2hex(random_bytes(4));
        mkdir($this->dir);
    }

    protected function tearDown(): void
    {
        foreach (glob($this->dir.'/{,*/}*', GLOB_BRACE) ?: [] as $file) {
            is_file($file) && unlink($file);
        }
        foreach (glob($this->dir.'/*', GLOB_ONLYDIR) ?: [] as $sub) {
            @rmdir($sub);
        }
        @rmdir($this->dir);
        putenv('OMMICOM_API_KEY');
        putenv('OMMICOM_PUBLIC_SCOPES');
        putenv('OMMICOM_OUTBOX_PATH');
        parent::tearDown();
    }

    private function html(): string
    {
        return MailBuilder::compile([
            ['type' => 'hero', 'data' => ['title' => 'Hello']],
            ['type' => 'button', 'data' => ['text' => 'Go', 'url' => 'https://a.test']],
            ['type' => 'footer', 'data' => ['company_name' => 'Acme', 'address' => '1 Road']],
        ]);
    }

    public function test_inbox_previews_apply_each_clients_limits(): void
    {
        $clients = collect(InboxSimulator::simulate($this->html()))->keyBy('id');

        $this->assertSame(['apple_mail', 'gmail_web', 'gmail_app', 'outlook_windows', 'outlook_dark', 'iphone'], $clients->keys()->all());
        $this->assertSame($this->html(), $clients['apple_mail']['html']);
        $this->assertStringNotContainsString('<style', $clients['gmail_app']['html']);
        $this->assertDoesNotMatchRegularExpression('/(?<![\w-])border-radius\s*:/', $clients['outlook_windows']['html']);
        $this->assertStringContainsString('border-radius', $clients['apple_mail']['html']);
        $this->assertStringContainsString('invert(1)', $clients['outlook_dark']['html']);
        $this->assertSame(375, $clients['iphone']['width']);
        $this->assertCount(2, InboxSimulator::simulate($this->html(), ['gmail_web', 'iphone']));
    }

    public function test_outlook_keeps_media_queries_and_quoted_values_intact(): void
    {
        $html = '<html><head><style>@media (max-width:600px){ .x{width:100%!important;max-width:100%} } .float:hover{color:red}</style></head>'
            .'<body><div style="background-image:url(\'a;b.png\');color:#111;border-radius:8px"></div>'
            .'<td style="background: #fff url(&quot;x.png&quot;) no-repeat;padding:4px"></td></body></html>';
        $outlook = InboxSimulator::simulate($html, ['outlook_windows'])[0]['html'];

        $this->assertStringContainsString('@media (max-width:600px){ .x{width:100%!important;} }', $outlook);
        $this->assertStringContainsString('.float:hover{color:red}', $outlook);
        $this->assertStringContainsString('style="color:#111;"', $outlook);
        $this->assertStringContainsString('style="padding:4px"', $outlook);
    }

    public function test_gmail_clips_large_emails_and_says_so(): void
    {
        $big = '<html><head></head><body>'.str_repeat('<p>'.str_repeat('x', 100).'</p>', 1200).'</body></html>';
        $gmail = InboxSimulator::simulate($big, ['gmail_web'])[0];

        $this->assertLessThan(InboxSimulator::GMAIL_CLIP_BYTES + 500, strlen($gmail['html']));
        $this->assertStringContainsString('[Message clipped]', $gmail['html']);
        $this->assertStringContainsString('Clipped', implode(' ', $gmail['notes']));
    }

    public function test_keys_are_hashed_scoped_and_checked_by_the_middleware(): void
    {
        $keys = new ApiKeyStore($this->dir.'/keys.json');
        $middleware = new RequireApiKey($keys);
        $call = fn (?string $token, string $scope) => $middleware->handle(
            tap(Request::create('/x'), fn (Request $r) => $token === null ? null : $r->headers->set('Authorization', 'Bearer '.$token)),
            fn () => response('ok'),
            $scope,
        )->getStatusCode();

        $this->assertSame(200, $call(null, 'render'), 'no keys at all: open');
        $this->assertSame(200, $call(null, 'admin'), 'admin is open to this machine only');

        file_put_contents($this->dir.'/keys.json', '{broken');
        $this->assertSame(503, $call(null, 'render'), 'an unreadable keys file never opens the API');
        unlink($this->dir.'/keys.json');

        $crm = $keys->create('CRM', ['templates:write', 'send']);
        $this->assertStringNotContainsString($crm['key'], (string) file_get_contents($this->dir.'/keys.json'));
        $this->assertSame(401, $call(null, 'render'));
        $this->assertSame(401, $call('omk_wrong', 'render'));
        $this->assertSame(200, $call($crm['key'], 'templates:read'), 'write includes read');
        $this->assertSame(200, $call($crm['key'], 'send'));
        $this->assertSame(403, $call($crm['key'], 'admin'));

        putenv('OMMICOM_PUBLIC_SCOPES=render');
        $this->assertSame(200, $call(null, 'render'));
        $this->assertSame(401, $call(null, 'send'));

        putenv('OMMICOM_API_KEY=master');
        $this->assertSame(200, $call('master', 'admin'));

        $this->assertTrue($keys->delete($crm['record']['id']));
        $this->assertSame(401, $call($crm['key'], 'send'));

        $this->expectException(\InvalidArgumentException::class);
        $keys->create('Bad', ['root']);
    }

    public function test_webhooks_are_signed_and_verifiable(): void
    {
        $store = new WebhookStore($this->dir.'/hooks.json');
        $hook = $store->create('https://crm.test/hook', ['template.updated']);
        $body = '{"event":"template.updated"}';
        $header = WebhookDispatcher::signature($hook['secret'], time(), $body);

        $this->assertStringStartsWith('whsec_', $hook['secret']);
        $this->assertArrayNotHasKey('secret', $store->all()[0]);
        $this->assertTrue(WebhookDispatcher::verify($hook['secret'], $header, $body));
        $this->assertFalse(WebhookDispatcher::verify('whsec_other', $header, $body));
        $this->assertFalse(WebhookDispatcher::verify($hook['secret'], $header, $body.' '));
        $this->assertFalse(WebhookDispatcher::verify($hook['secret'], WebhookDispatcher::signature($hook['secret'], time() - 3600, $body), $body));

        $this->assertFalse(WebhookStore::validUrl('http://169.254.169.254/latest/meta-data'));
        $this->assertTrue(WebhookStore::validUrl('http://10.0.0.5/crm-hook'));

        $this->expectException(\InvalidArgumentException::class);
        $store->create('file:///etc/passwd');
    }

    public function test_a_test_send_without_a_transport_lands_in_the_outbox(): void
    {
        putenv('OMMICOM_OUTBOX_PATH='.$this->dir.'/outbox');
        $result = (new TestSender)->send(['a@example.com'], '[Test] Hi', $this->html(), 'Hi');

        $this->assertSame('outbox', $result['transport']);
        $eml = (string) file_get_contents($this->dir.'/outbox/'.$result['file']);
        $this->assertStringContainsString('Subject: [Test] Hi', $eml);
        $this->assertStringContainsString('X-Ommicom-Test: 1', $eml);
    }
}
