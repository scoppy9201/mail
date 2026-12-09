## Download (fastest)

Get the bundle from the [download page](/download), unpack it and run `./bin/ommicom` (`bin\ommicom.cmd` on Windows). The site, editor and API then run at http://127.0.0.1:8000 as one PHP process, with about 30 MB of RAM. You only need PHP 8.3+.

Pick how you will use Ommicom Mail. The package is all a Laravel app needs. The API and web app are for other stacks and for trying the editor.

## Laravel package

```bash
composer require ommicom/mail
php artisan vendor:publish --tag=mail-builder-config   # optional
php artisan vendor:publish --tag=mail-builder-views    # optional
```

Then set the footer identity in `.env`. See [Configuration](/docs/configuration).

## Run the API and web app

You need PHP 8.3+, Composer and Node.js 18+.

::: tabs
== macOS
Install PHP and Composer with [Homebrew](https://brew.sh) (`brew install php composer node`) or [Laravel Herd](https://herd.laravel.com).

```bash
git clone https://github.com/scoppy9201/mail.git ommicom-mail && cd ommicom-mail
composer install
npm --prefix apps/web install
php apps/api/artisan serve &
npm --prefix apps/web run dev
```
== Windows
Use [Laragon](https://laragon.org) or [Laravel Herd](https://herd.laravel.com), which include PHP and Composer. Run this in PowerShell.

```powershell
git clone https://github.com/scoppy9201/mail.git ommicom-mail; cd ommicom-mail
composer install
npm --prefix apps/web install
Start-Process php "apps/api/artisan serve"
npm --prefix apps/web run dev
```
== Linux
Install PHP with the `mbstring`, `dom`, `xml` and `curl` extensions, then Composer and Node.js. On Debian or Ubuntu: `sudo apt install php-cli php-mbstring php-xml php-curl composer nodejs npm`.

```bash
git clone https://github.com/scoppy9201/mail.git ommicom-mail && cd ommicom-mail
composer install
npm --prefix apps/web install
php apps/api/artisan serve &
npm --prefix apps/web run dev
```
:::

Open http://127.0.0.1:5173 for the site and editor. The API answers on http://127.0.0.1:8000/api/v1.

## Check it works

```bash
curl http://127.0.0.1:8000/api/v1/health
# {"status":"ok","version":"v1"}
```

## SDKs

| Stack | Install |
| --- | --- |
| Node.js | `npm install @ommicom/mail` |
| React | `npm install @ommicom/mail-react` |
| .NET | `dotnet add package Ommicom.Mail` |
| PHP (no Laravel) | `composer require ommicom/mail-client` |

The SDKs are not published to npm, NuGet or Packagist yet. Until they are, install them from the `sdks/` folder of this repo.

## Remove

```bash
composer remove ommicom/mail
rm config/mail-builder.php
```
