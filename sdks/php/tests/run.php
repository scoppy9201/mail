<?php

// Dependency-free tests: a fake transport stands in for the server.  php tests/run.php
declare(strict_types=1);
require __DIR__.'/../src/Client.php';
require __DIR__.'/../src/OmmicomException.php';
require __DIR__.'/../src/Slot.php';

use Ommicom\MailClient\Client;
use Ommicom\MailClient\OmmicomException;
use Ommicom\MailClient\Slot;

$failures = 0;
function check(string $name, callable $fn): void
{
    global $failures;
    try {
        $fn();
        echo "ok   {$name}\n";
    } catch (Throwable $e) {
        $failures++;
        echo "FAIL {$name}: {$e->getMessage()}\n";
    }
}
function ensure(bool $ok, string $what): void
{
    if (! $ok) {
        throw new RuntimeException($what);
    }
}

check('render sends the document and API key', function () {
    $seen = [];
    $client = new Client('http://x/', 'secret', transport: function ($method, $url, $headers, $body) use (&$seen) {
        $seen = compact('method', 'url', 'headers', 'body');

        return [200, '{"html":"<html>ok</html>","text":"ok"}'];
    });
    $result = $client->render(['subject' => 'Hi', 'slots' => [Slot::hero(['title' => 'Hello']), Slot::button('Go', 'https://x.y')]], text: true);
    ensure($result === ['html' => '<html>ok</html>', 'text' => 'ok'], 'result');
    ensure($seen['method'] === 'POST' && $seen['url'] === 'http://x/api/v1/renders', 'url');
    ensure($seen['headers']['Authorization'] === 'Bearer secret', 'auth');
    $body = json_decode($seen['body'], true);
    ensure($body['options'] === ['text' => true] && $body['slots'][1]['data']['url'] === 'https://x.y', 'body');
});

check('render and audit send a recipient context only when given', function () {
    $bodies = [];
    $client = new Client('http://x/', transport: function ($method, $url, $headers, $body) use (&$bodies) {
        $bodies[] = json_decode($body, true);

        return [200, str_ends_with($url, 'audits') ? '{"score":90,"status":"healthy","html_size_bytes":1,"checks":[]}' : '{"html":"x","text":null}'];
    });
    $doc = ['slots' => [['type' => 'divider', 'repeat' => ['each' => 'cart.items']]]];
    $client->render($doc, context: ['contact' => ['first_name' => 'Alex']]);
    $client->audit($doc, ['contact' => ['first_name' => 'Alex']]);
    $client->render($doc);
    ensure($bodies[0]['context'] === ['contact' => ['first_name' => 'Alex']], 'render context');
    ensure($bodies[1]['context']['contact']['first_name'] === 'Alex', 'audit context');
    ensure(! isset($bodies[2]['context']), 'no context');
    ensure($bodies[0]['slots'][0]['repeat'] === ['each' => 'cart.items'], 'repeat kept');
});

check('validation errors become OmmicomException', function () {
    $client = new Client(transport: fn () => [422, '{"message":"Bad block","errors":{"slots.0.type":["Bad block"]}}']);
    try {
        $client->render(['slots' => [['type' => 'nope']]]);
        throw new RuntimeException('expected an exception');
    } catch (OmmicomException $e) {
        ensure($e->status === 422 && $e->getMessage() === 'Bad block' && $e->errors['slots.0.type'] === ['Bad block'], 'exception');
    }
});

check('health is false when the server is down', function () {
    ensure((new Client('http://127.0.0.1:1', timeout: 2))->health() === false, 'health');
});

echo $failures === 0 ? "All tests passed.\n" : "{$failures} test(s) failed.\n";
exit($failures === 0 ? 0 : 1);
