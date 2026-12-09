# Ommicom Mail

Trình thiết kế email kéo thả cho Laravel, tạo ra email responsive và hiển thị đúng trên Outlook. Có thể dùng theo hai cách:

- **Package PHP** `ommicom/mail`, cài thẳng vào dự án Laravel.
- **REST API** (`apps/api`) cho các ngôn ngữ khác, qua SDK Node.js, React, .NET và PHP.

## Cấu trúc thư mục

```
src/            Package PHP (namespace Ommicom\MailBuilder): compiler, 31 block, audit, merge tag, Filament field
config/         mail-builder.php
resources/
  views/        Blade template của các block
  js/editor/    Editor kéo thả <ommicom-mail-editor> (JS thuần)
  dist/         Bản build của editor (scripts/build-editor.mjs)
routes/         Route editor tuỳ chọn của package
apps/
  api/          App Laravel nhỏ: REST API /api/v1
  web/          Trang giới thiệu, Docs, Changelog và editor (Vue 3 + TypeScript)
sdks/
  node/         @ommicom/mail        client TypeScript cho Node.js / Bun / Deno
  react/        @ommicom/mail-react  hook và component <EmailPreview />
  dotnet/       Ommicom.Mail         client cho .NET 8+
  php/          ommicom/mail-client  client HTTP cho PHP ngoài Laravel
docs/           Tài liệu (guide/*.md, hiển thị ở /docs)
scripts/        Script build editor
tests/          Test package (Pest) và editor (node --test)
workbench/      Trang demo khi phát triển package (Vue 3; demo Filament vẫn dùng Blade/Livewire)
```

## Bản tải về (gọn nhất)

Tải `ommicom-mail.zip` hoặc `.tar.gz` ở trang `/download` (hoặc GitHub Releases), giải nén rồi chạy `./bin/ommicom` (Windows: `bin\ommicom.cmd`). Web, editor và API chạy trong một tiến trình PHP, tốn khoảng 30 MB RAM, không cần Node hay database. Bản này được workflow `release.yml` tạo khi bạn đẩy tag `v*`.

## Chạy trên máy

Cần PHP 8.3+, Composer và Node.js 18+.

```sh
composer install
npm --prefix apps/web install

php apps/api/artisan serve           # API: http://127.0.0.1:8000/api/v1
npm --prefix apps/web run dev        # Web + editor: http://127.0.0.1:5173
```

Dev server của web chuyển `/api/*` sang `STUDIO_BACKEND_URL` (mặc định `http://127.0.0.1:8000`).

## REST API

Chi tiết xem ở [docs/guide/rest-api.md](docs/guide/rest-api.md).

| Method | Đường dẫn | Mô tả |
| --- | --- | --- |
| GET | `/api/v1/health` | Kiểm tra server |
| GET | `/api/v1/slots` | Danh sách block và các trường |
| POST | `/api/v1/previews` | HTML preview cho editor |
| POST | `/api/v1/renders` | Document → `{ html, text }` |
| POST | `/api/v1/audits` | Báo cáo kiểm tra trước khi gửi |

Nếu đặt `OMMICOM_API_KEY` trong `apps/api/.env`, `renders` và `audits` sẽ yêu cầu `Authorization: Bearer <key>`.

## SDK

| Ngôn ngữ | Cài đặt | Test |
| --- | --- | --- |
| Node.js | `npm install @ommicom/mail` | `cd sdks/node && npm test` |
| React | `npm install @ommicom/mail-react` | `cd sdks/react && npm run build` |
| .NET | `dotnet add package Ommicom.Mail` | `dotnet run --project sdks/dotnet/tests/Ommicom.Mail.Tests` |
| PHP | `composer require ommicom/mail-client` | `php sdks/php/tests/run.php` |

Các SDK chưa được đăng lên npm, NuGet hay Packagist. Trước khi đăng, có thể dùng trực tiếp từ thư mục `sdks/`.

## Package Laravel

```sh
composer require ommicom/mail
```

Xem [docs/guide/quickstart.md](docs/guide/quickstart.md).

## Workbench (demo khi phát triển package)

```sh
npm --prefix workbench install
npm --prefix workbench run build     # hoặc run dev để tự build lại khi sửa
vendor/bin/testbench serve           # http://127.0.0.1:8000
```

## Test

```sh
composer test                        # Pest
npm run test:js                      # editor
node scripts/build-editor.mjs --check
```

## Giấy phép

[MIT](LICENSE.md).
