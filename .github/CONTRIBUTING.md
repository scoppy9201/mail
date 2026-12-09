# Contributing to Ommicom Mail

Thanks for helping! Bug reports, docs fixes, new blocks, templates and SDK improvements are all welcome.

## Before you start

- Search the [issues](https://github.com/scoppy9201/mail/issues) first. For a large change, open an issue to discuss it before you write the code.
- Security problems go through [SECURITY.md](SECURITY.md), never through a public issue.
- By taking part you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).

## Set up

You need PHP 8.3+, Composer and Node.js 18+.

```sh
git clone https://github.com/scoppy9201/mail.git
cd mail
composer install
npm install
npm --prefix apps/web install

php apps/api/artisan serve      # API on http://127.0.0.1:8000
npm --prefix apps/web run dev   # site and editor on http://127.0.0.1:5173
```

## Where things live

| Path | What |
| --- | --- |
| `src/` | The Laravel package: compiler, blocks, audit, merge tags |
| `resources/js/editor/` | The `<ommicom-mail-editor>` web component |
| `apps/api/` | The REST API (`/api/v1`) |
| `apps/web/` | Website, docs, changelog and editor page (Vue 3) |
| `sdks/` | Node.js, React, .NET and PHP clients |
| `docs/guide/` | Docs pages shown at `/docs` |

## Checks

Run these before you open a pull request:

```sh
composer test                          # Pest
vendor/bin/pint --test                 # code style
npm run test:js                        # editor tests
node scripts/build-editor.mjs --check  # the editor bundle is up to date
npm --prefix apps/web run build        # the site builds
```

If you change the editor, rebuild it with `node scripts/build-editor.mjs` and commit `resources/dist`.

## Pull requests

- Keep one change per pull request, on a branch off `main`.
- Write commit messages in the [Conventional Commits](https://www.conventionalcommits.org) style: `feat:`, `fix:`, `docs:`, `chore:`, `ci:`, `refactor:`, `test:`.
- Add or update tests for a behaviour change, and docs for a user-facing one.
- Add a line under `## [Unreleased]` in [CHANGELOG.md](../CHANGELOG.md).

## Releases

The maintainer moves the Unreleased notes to a version heading and pushes a `vX.Y.Z` tag. The release workflow builds the download bundle and publishes the GitHub release from the changelog.
