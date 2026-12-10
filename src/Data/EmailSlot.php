<?php

declare(strict_types=1);

namespace Ommicom\MailBuilder\Data;

use Illuminate\Support\Arr;
use InvalidArgumentException;
use Ommicom\MailBuilder\Enums\SlotType;
use Ommicom\MailBuilder\Schema\CustomSlotType;
use Ommicom\MailBuilder\Schema\SlotRegistry;

class EmailSlot
{
    /**
     * @param  array<string, mixed>  $data
     * @param  array<string, mixed>|null  $visibility  `{field, operator, value}`: show the slot only when the recipient matches
     * @param  array{each?: string, as?: string}|null  $repeat  Render the slot once per item of the list at `each`, as `as`
     */
    public function __construct(
        public readonly SlotType|CustomSlotType $type,
        public readonly array $data = [],
        public readonly ?array $visibility = null,
        public readonly ?array $repeat = null,
    ) {}

    /**
     * The list path and item name of a repeat, or null when the slot does not repeat or the repeat is not well formed.
     *
     * @return array{each: string, as: string}|null
     */
    public function repeatRule(): ?array
    {
        $each = $this->repeat['each'] ?? null;
        $as = $this->repeat['as'] ?? 'item';

        if (! is_string($each) || preg_match('/^[a-zA-Z0-9_]+(\.[a-zA-Z0-9_]+)*$/', $each) !== 1) {
            return null;
        }

        // `loop` is reserved for the position of the item.
        if (! is_string($as) || $as === 'loop' || preg_match('/^[a-zA-Z_][a-zA-Z0-9_]*$/', $as) !== 1) {
            $as = 'item';
        }

        return ['each' => $each, 'as' => $as];
    }

    /**
     * Create an EmailSlot from an untyped array payload.
     *
     * @param  array<string, mixed>  $payload
     */
    public static function fromArray(array $payload): self
    {
        $rawType = $payload['type'] ?? null;

        if (! is_string($rawType)) {
            throw new InvalidArgumentException('Missing or invalid "type" in email slot payload.');
        }

        $type = SlotType::tryFrom($rawType) ?? app(SlotRegistry::class)->get($rawType);

        if ($type === null) {
            throw new InvalidArgumentException("Unsupported email slot type [{$rawType}].");
        }

        /** @var array<string, mixed> $data */
        $data = isset($payload['data']) && is_array($payload['data'])
            ? $payload['data']
            : array_diff_key($payload, ['type' => true, 'visibility' => true, 'repeat' => true]);

        /** @var array<string, mixed>|null $visibility */
        $visibility = $payload['visibility'] ?? ($data['visibility'] ?? null);
        if (isset($data['visibility'])) {
            unset($data['visibility']);
        }

        /** @var array{each?: string, as?: string}|null $repeat */
        $repeat = isset($payload['repeat']) && is_array($payload['repeat']) ? $payload['repeat'] : null;

        return new self($type, $data, $visibility, $repeat);
    }

    /**
     * Convert slot into an array.
     *
     * @return array{type: string, data: array<string, mixed>, visibility?: array<string, mixed>, repeat?: array<string, mixed>}
     */
    public function toArray(): array
    {
        $arr = [
            'type' => $this->key(),
            'data' => $this->data,
        ];

        if ($this->visibility !== null) {
            $arr['visibility'] = $this->visibility;
        }

        if ($this->repeat !== null) {
            $arr['repeat'] = $this->repeat;
        }

        return $arr;
    }

    public function key(): string
    {
        return $this->type instanceof SlotType ? $this->type->value : $this->type->key();
    }

    public function viewName(): string
    {
        return $this->type instanceof SlotType ? $this->type->viewName() : $this->type->view();
    }

    /**
     * Retrieve a specific attribute with fallback.
     */
    public function get(string $key, mixed $default = null): mixed
    {
        return $this->data[$key] ?? $default;
    }

    /**
     * Determine if this slot should be visible given a recipient context.
     *
     * @param  array<string, mixed>  $context
     */
    public function matchesContext(array $context): bool
    {
        if (empty($this->visibility)) {
            return true;
        }

        $field = (string) ($this->visibility['field'] ?? '');
        $operator = (string) ($this->visibility['operator'] ?? 'equals');
        $expected = $this->visibility['value'] ?? null;

        if (empty($field)) {
            return true;
        }

        $actual = Arr::get($context, $field);
        $scalar = is_scalar($actual) ? (string) $actual : '';
        $wanted = is_scalar($expected) ? (string) $expected : '';

        return match ($operator) {
            'equals' => is_scalar($actual) && $scalar === $wanted,
            'not_equals' => ! is_scalar($actual) || $scalar !== $wanted,
            'contains' => is_array($actual)
                ? in_array(strtolower($wanted), array_map(fn (mixed $item): string => is_scalar($item) ? strtolower((string) $item) : '', $actual), true)
                : str_contains(strtolower($scalar), strtolower($wanted)),
            'is_empty' => empty($actual),
            'is_not_empty' => ! empty($actual),
            'greater_than' => is_numeric($actual) && is_numeric($expected) && (float) $actual > (float) $expected,
            'less_than' => is_numeric($actual) && is_numeric($expected) && (float) $actual < (float) $expected,
            'in' => is_scalar($actual) && in_array(strtolower(trim($scalar)), array_map(fn (string $option): string => strtolower(trim($option)), explode(',', $wanted)), true),
            default => true,
        };
    }
}
