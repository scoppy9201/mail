`MailEditor` puts the drag-and-drop editor in a Filament form. It is a drop-in for `EmailSlotBuilder::make('slots')`: the state is the same list of slots (`{type, data}`), so it saves to the same column.

```php
use Ommicom\MailBuilder\Filament\Components\MailEditor;

MailEditor::make('slots')
    ->label('Email content')
    ->theme(['container_width' => 640]);   // optional: the theme of the preview (see `mail-builder.defaults`)
```

The theme can also be a closure, evaluated for every preview, so the preview follows the form. For example, with the theme's fields in the same form under `theme.*`:

```php
MailEditor::make('slots')->theme(fn (Get $get): array => $get('theme') ?? []);
```

The field's theme wins over a theme sent by the browser.

- **No routes and no extra setup for the preview.** The field renders the preview itself, through Livewire, so it runs under the panel's own authentication and authorization. (The routes in section 8 are for use outside Filament.)
- **Publish the assets** with Filament's own command, the first time and after an update: `php artisan filament:assets`.
- **State from either shape.** A column holding Filament's keyed Builder items or a plain list both load, and the field saves a plain list. Slots of a type the field does not know are kept as they are.
- **It follows the form.** When the form changes the state itself, for example an action that applies a preset with `$set('slots', ...)`, the editor shows the new content.
- A disabled field is shown but cannot be edited.
