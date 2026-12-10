<?php

declare(strict_types=1);

namespace Ommicom\Api\Support;

use RuntimeException;

/**
 * A small JSON file read and written whole. Writes go to a temporary file that replaces the old one in one rename, under
 * a lock on a side file, so a reader never sees a half-written or empty file and two writers never interleave.
 */
final class JsonFile
{
    public function __construct(private readonly string $path) {}

    public function exists(): bool
    {
        return is_file($this->path);
    }

    /**
     * @return array<mixed> `[]` when the file does not exist
     *
     * @throws RuntimeException when it exists but cannot be read or is not a JSON array: callers must fail closed
     */
    public function read(): array
    {
        if (! is_file($this->path)) {
            return [];
        }

        $raw = @file_get_contents($this->path);
        $data = $raw === false ? null : json_decode($raw, true);

        if (! is_array($data)) {
            throw new RuntimeException("{$this->path} cannot be read or is not valid JSON.");
        }

        return $data;
    }

    /**
     * Read, change and write back in one locked step.
     *
     * @template T
     *
     * @param  callable(array<mixed>): array{0: array<mixed>, 1: T}  $change  gets the data, returns [new data, result]
     * @return T
     */
    public function update(callable $change): mixed
    {
        $directory = dirname($this->path);

        if (! is_dir($directory)) {
            mkdir($directory, 0775, true);
        }

        $lock = fopen($this->path.'.lock', 'c');

        if ($lock === false) {
            throw new RuntimeException("Cannot lock {$this->path}.");
        }

        try {
            flock($lock, LOCK_EX);
            [$next, $result] = $change($this->read());

            $temp = $this->path.'.'.bin2hex(random_bytes(4)).'.tmp';
            file_put_contents($temp, (string) json_encode($next, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));

            if (! @rename($temp, $this->path)) {
                @unlink($temp);

                throw new RuntimeException("Cannot write {$this->path}.");
            }

            return $result;
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }
}
