1.0.0 is the first release, so there is nothing to upgrade from yet.

## Versioning

Ommicom Mail follows [Semantic Versioning](https://semver.org):

- **Patch** (1.0.x): fixes only. Safe to update.
- **Minor** (1.x.0): new features. Existing emails render the same.
- **Major** (x.0.0): may change output or public types. Each major release lists its upgrade steps in the [changelog](/changelog).

## Updating

```bash
composer update ommicom/mail
php artisan view:clear
```

If you published the views, compare them with the package's views after a minor or major update.
