<?php

declare(strict_types=1);

namespace Ommicom\MailBuilder\Tests;

use Ommicom\MailBuilder\MailBuilderServiceProvider;
use Ommicom\MailBuilder\Support\OutboundUrlGuard;
use Ommicom\MailBuilder\Tests\Support\FakeOutboundUrlGuard;
use Orchestra\Testbench\TestCase as Orchestra;

abstract class TestCase extends Orchestra
{
    protected function setUp(): void
    {
        parent::setUp();

        // Tests never use real DNS: see FakeOutboundUrlGuard.
        $this->app->bind(OutboundUrlGuard::class, FakeOutboundUrlGuard::class);
    }

    /**
     * @return list<class-string>
     */
    protected function getPackageProviders($app): array
    {
        return [MailBuilderServiceProvider::class];
    }
}
