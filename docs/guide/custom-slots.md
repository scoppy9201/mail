Register your own slot type with the `SlotRegistry` singleton. A registered slot compiles, exports, validates, previews, appears in `SlotSchemaRegistry::toArray()`, and gets a block in the Filament `EmailSlotBuilder`.

```php
use Ommicom\MailBuilder\Enums\SlotGroup;
use Ommicom\MailBuilder\Schema\CustomSlotType;
use Ommicom\MailBuilder\Schema\FieldType;
use Ommicom\MailBuilder\Schema\SlotField;
use Ommicom\MailBuilder\Schema\SlotRegistry;
use Ommicom\MailBuilder\Schema\SlotSchema;

final class SpotlightSlot implements CustomSlotType
{
    public function key(): string
    {
        return 'spotlight';
    }

    public function label(): string
    {
        return 'Product Spotlight';
    }

    public function shortLabel(): string
    {
        return 'Spotlight';
    }

    public function description(): string
    {
        return 'Highlights one product.';
    }

    public function group(): SlotGroup
    {
        return SlotGroup::Commerce;
    }

    public function view(): string
    {
        return 'emails.slots.spotlight';
    }

    public function schema(): SlotSchema
    {
        return new SlotSchema($this, 'star', [
            new SlotField('headline', FieldType::Text, 'Headline', required: true),
            new SlotField('blurb', FieldType::RichText, 'Blurb'),
        ]);
    }
}

app(SlotRegistry::class)->register(new SpotlightSlot);
```

- **Keys.** A key matches `/^[a-z][a-z0-9_]*$/`, cannot collide with a built-in slot type, and can be registered once. The schema must be built for the same key. `register()` throws `InvalidArgumentException` otherwise.
- **Registry methods.** `register()`, `get()`, `has()`, `keys()`, `all()` and `flush()`.
- **Unescaped fields.** A view that prints a field unescaped must declare the field `FieldType::RichText`, or pass `rawHtml: true` to its `SlotField`, so the value goes through `RawHtmlSanitizer`.
- **Plain text.** Implement `Ommicom\MailBuilder\Schema\ProvidesPlainText` and its `plainText(array $data): string` method to control the slot's plain-text output. Without it, the plain-text fallback extracts text from the compiled HTML.
- **Lookups.** `SlotSchemaRegistry::forKey($key)` returns the schema for a built-in or custom key. `EmailSlot::fromArray()` resolves a custom key through the registry.
