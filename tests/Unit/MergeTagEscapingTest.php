<?php

declare(strict_types=1);

use Ommicom\MailBuilder\Data\EmailDocument;
use Ommicom\MailBuilder\Mail\TemplateMailable;
use Ommicom\MailBuilder\MailBuilder;
use Ommicom\MailBuilder\MergeTags\MergeTagInterpolator;

it('leaves values as they are unless asked to escape', function (): void {
    $interpolator = new MergeTagInterpolator;

    expect($interpolator->interpolate('Hi {{ name }}', ['name' => '<b>Pat</b>']))->toBe('Hi <b>Pat</b>');
});

it('escapes values from the context where asked, but not the template author\'s own text', function (): void {
    $interpolator = new MergeTagInterpolator;
    $html = '<p>Hi {{ name }}, {{ missing | default:"<em>friend</em>" }}</p><a href="{{ url }}">go</a>';

    $out = $interpolator->interpolate($html, ['name' => '<script>alert(1)</script>', 'url' => 'https://x.test/?a=1&b="2"'], escape: true);

    expect($out)->toContain('Hi &lt;script&gt;alert(1)&lt;/script&gt;')
        ->and($out)->toContain('<em>friend</em>')
        ->and($out)->toContain('href="https://x.test/?a=1&amp;b=&quot;2&quot;"')
        ->and($out)->not->toContain('<script>');
});

it('puts markup in through the raw filter only when the caller allows it, and only there', function (): void {
    $interpolator = new MergeTagInterpolator;
    $context = ['table' => '<table></table>', 'note' => '<i>x</i>'];

    expect($interpolator->interpolate('{{ table | raw }} / {{ note }}', $context, escape: true, allowRaw: true))->toBe('<table></table> / &lt;i&gt;x&lt;/i&gt;')
        ->and($interpolator->interpolate('{{ table | raw }} / {{ note }}', $context, escape: true))->toBe('&lt;table&gt;&lt;/table&gt; / &lt;i&gt;x&lt;/i&gt;');
});

it('applies the other filters before escaping', function (): void {
    $out = (new MergeTagInterpolator)->interpolate('{{ name | upper }}', ['name' => 'a&b'], escape: true);

    expect($out)->toBe('A&amp;B');
});

it('escapes in the HTML of a TemplateMailable, not in the subject or the plain text', function (): void {
    $mail = new TemplateMailable(
        template: '<p>Hello {{ name }}</p>',
        data: ['name' => "O'Brien <x>\r\nBcc: evil@example.com"],
        subjectLine: 'Receipt for {{ name }}',
    );

    expect($mail->compiledHtml)->toContain('O&#039;Brien &lt;x&gt;')
        ->and($mail->subjectLine)->toBe("Receipt for O'Brien <x> Bcc: evil@example.com")
        ->and($mail->subjectLine)->not->toContain("\n")
        ->and($mail->compiledPlainText)->toContain("O'Brien");
});

it('only sends a List-Unsubscribe header for an http(s) or mailto address with nothing that can end the value', function (string $url, bool $sent): void {
    $mail = new TemplateMailable(template: '<p>Hi</p>', data: ['unsubscribe_url' => $url], subjectLine: 'S');

    $headers = $mail->headers()->text;

    expect(isset($headers['List-Unsubscribe']))->toBe($sent);
})->with([
    'https' => ['https://example.com/u/1?x=1&y=2', true],
    'mailto' => ['mailto:unsubscribe@example.com?subject=stop', true],
    'javascript' => ['javascript:alert(1)', false],
    'data' => ['data:text/html,x', false],
    'closing bracket' => ['https://example.com/u>, <https://evil.example/x', false],
    'newline' => ["https://example.com/u\r\nBcc: x@example.com", false],
    'space' => ['https://example.com/a b', false],
]);

it('keeps MailBuilder::interpolate unescaped by default for the campaign code that escapes its own values', function (): void {
    expect(MailBuilder::interpolate('{{ a }}', ['a' => '<b>']))->toBe('<b>')
        ->and(MailBuilder::interpolate('{{ a }}', ['a' => '<b>'], escape: true))->toBe('&lt;b&gt;');
});

dataset('markup slots', [
    'html slot' => [['type' => 'html', 'field' => 'html']],
    'body text slot' => [['type' => 'body_text', 'field' => 'content']],
]);

it('escapes a raw filtered value in a document, however the tag was written', function (array $slot, string $content): void {
    $html = MailBuilder::compile(
        [['type' => $slot['type'], 'data' => [$slot['field'] => $content]]],
        ['interpolate' => true, 'context' => ['name' => '<img src=x onerror=alert(1)>']],
    );

    expect($html)->toContain('&lt;img src=x onerror=alert(1)&gt;')
        ->and($html)->not->toContain('<img src=x');
})->with('markup slots')->with([
    'plain' => ['<p>{{ name | raw }}</p>'],
    'formed after sanitizing' => ['<p>{<script></script>{ name | raw }<script></script>}</p>'],
]);

it('escapes a raw filtered value in a TemplateMailable built from a document', function (array $slot, string $content): void {
    $mail = new TemplateMailable(
        template: EmailDocument::fromArray(['slots' => [['type' => $slot['type'], 'data' => [$slot['field'] => $content]]]]),
        data: ['name' => '<img src=x onerror=alert(1)>'],
    );

    expect($mail->compiledHtml)->toContain('&lt;img src=x onerror=alert(1)&gt;')
        ->and($mail->compiledHtml)->not->toContain('<img src=x');
})->with('markup slots')->with([
    'plain' => ['<p>{{ name | raw }}</p>'],
    'formed after sanitizing' => ['<p>{<script></script>{ name | raw }<script></script>}</p>'],
]);

it('escapes a raw filtered value in a TemplateMailable built from slot arrays', function (): void {
    $mail = new TemplateMailable(
        template: [['type' => 'body_text', 'data' => ['content' => '<p>{{ name | raw }}</p>']]],
        data: ['name' => '<img src=x onerror=alert(1)>'],
    );

    expect($mail->compiledHtml)->not->toContain('<img src=x');
});

it('keeps the raw filter for a template string the host app wrote', function (): void {
    $mail = new TemplateMailable(template: '<p>{{ table | raw }}</p>', data: ['table' => '<table><tr><td>1</td></tr></table>']);

    expect($mail->compiledHtml)->toContain('<p><table><tr><td>1</td></tr></table></p>');
});

it('escapes context values when a document is compiled with interpolation', function (): void {
    $html = MailBuilder::compile(
        [['type' => 'body_text', 'data' => ['content' => '<p>Hi {{ name }}</p>']]],
        ['interpolate' => true, 'context' => ['name' => '<script>alert(1)</script>']],
    );

    expect($html)->toContain('Hi &lt;script&gt;alert(1)&lt;/script&gt;')
        ->and($html)->not->toContain('<script>alert(1)');
});
