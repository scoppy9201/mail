How to run the checks for each part of the repo.

## PHP package

```bash
composer install
composer test      # Pest, via Orchestra Testbench
composer analyse   # PHPStan level 8 with Larastan
```

## Editor

```bash
npm run test:js                        # model and history tests
node scripts/build-editor.mjs --check  # the built files in resources/dist are up to date
```

## Workbench

A demo app for working on the package: the editor in a Vue 3 page and the Filament field in a Livewire form.

```bash
npm --prefix workbench install
npm --prefix workbench run dev     # rebuilds on change
vendor/bin/testbench serve         # / and /filament
```

## SDKs

```bash
cd sdks/node && npm test
cd sdks/react && npm run build
dotnet run --project sdks/dotnet/tests/Ommicom.Mail.Tests
php sdks/php/tests/run.php
```
