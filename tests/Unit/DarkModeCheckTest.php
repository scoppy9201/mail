<?php

declare(strict_types=1);

use Ommicom\MailBuilder\Audit\DarkModeSimulator;
use Ommicom\MailBuilder\Audit\EmailPreFlightAuditor;

it('swaps whole colours only, once each', function (): void {
    $dark = DarkModeSimulator::simulate('<body style="x"><p style="color: #fff7ed; background-color:#ffffff; border-color: #0f172a; color:#000">a</p></body>')['dark_html'];

    expect($dark)->toContain('color: #fff7ed')
        ->and($dark)->toContain('background-color:#1a1a1a')
        ->and($dark)->toContain('border-color: #f8fafc')
        ->and($dark)->toContain('color:#ffffff');
});

it('warns about a transparent logo in dark mode, and passes a plain email', function (): void {
    $auditor = app(EmailPreFlightAuditor::class);
    $head = '<html><head><meta name="color-scheme" content="light dark"></head><body>';
    $find = fn (string $html) => collect($auditor->audit($html, ['check_authentication' => false])->checks)->firstWhere('id', 'dark_mode');

    expect($find($head.'<img src="https://x.test/logo.png" alt="Logo"></body></html>')->status)->toBe('warning')
        ->and($find($head.'<p>Hello</p></body></html>')->status)->toBe('pass')
        ->and($find('<html><body><p>Hello</p></body></html>')->status)->toBe('warning');
});
