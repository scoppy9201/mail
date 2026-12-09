`apps/api` is a small Laravel app that serves the [REST API](/docs/rest-api). Run it next to services written in other languages, or behind your own gateway.

## Run it

```bash
composer install
cp apps/api/.env.example apps/api/.env
php apps/api/artisan key:generate
php apps/api/artisan serve --host=0.0.0.0 --port=8000
```

For production, point a web server (Nginx, Caddy, Apache) at `apps/api/public` with PHP-FPM, as you would any Laravel app.

## Settings

| Variable | Meaning |
| --- | --- |
| `OMMICOM_API_KEY` | When set, `POST /renders` and `POST /audits` need `Authorization: Bearer <key>` |
| `MAIL_BUILDER_COMPANY_NAME` | Default company name in footers |
| `MAIL_BUILDER_ADDRESS` | Default mailing address in footers |
| `APP_URL` | Public URL of the API |

## Nginx

```nginx
server {
    listen 80;
    server_name mail-api.example.com;
    root /srv/ommicom-mail/apps/api/public;
    index index.php;

    location / { try_files $uri /index.php?$query_string; }
    location ~ \.php$ {
        include fastcgi_params;
        fastcgi_pass unix:/run/php/php8.3-fpm.sock;
        fastcgi_param SCRIPT_FILENAME $realpath_root$fastcgi_script_name;
    }
}
```

## Security

- Set `OMMICOM_API_KEY` on any server that is reachable from outside your network.
- `previews` returns HTML for the editor's sandboxed iframe only. Never send it as an email.
- Feed blocks fetch URLs at render time. Public addresses only. See [Feed blocks](/docs/feed-blocks).
