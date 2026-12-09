Requires `filament/forms` ^5.0. To integrate the modular slot builder into any Filament Resource:

```php
use Ommicom\MailBuilder\Filament\Components\EmailSlotBuilder;

public static function form(Schema $schema): Schema
{
    return $schema->components([
        EmailSlotBuilder::make('slots'),
    ]);
}
```
