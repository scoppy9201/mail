<div align="center">

<img src="docs/editor.png" alt="Ommicom Mail editor" width="860">

# Ommicom Mail

**Trình thiết kế email kéo thả cho Laravel: template có sẵn, biến động, preview responsive, xuất HTML chuẩn Outlook và tích hợp CRM qua REST API.**

[![Release](https://img.shields.io/github/v/release/scoppy9201/mail?style=flat-square&color=4f8a2a)](https://github.com/scoppy9201/mail/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-4f8a2a?style=flat-square)](LICENSE.md)
[![PHP 8.3+](https://img.shields.io/badge/php-8.3%2B-777bb4?style=flat-square)](composer.json)
[![Laravel 12 | 13](https://img.shields.io/badge/laravel-12%20%7C%2013-ff2d20?style=flat-square)](composer.json)
[![API, web & SDKs](https://img.shields.io/github/actions/workflow/status/scoppy9201/mail/sdks.yml?style=flat-square&label=build)](https://github.com/scoppy9201/mail/actions)

[Tải về](https://github.com/scoppy9201/mail/releases/latest) · [Tài liệu](docs/guide) · [REST API](docs/guide/rest-api.md) · [Changelog](CHANGELOG.md) · [Lộ trình](ROADMAP.md)

</div>

---

## Tính năng

| | |
| --- | --- |
| 🧱 **31 block responsive** | Hero, nội dung, cột, sản phẩm, đếm ngược, feed RSS... tự co về một cột trên điện thoại, giữ bố cục trên Outlook. |
| 🗂️ **Quản lý template** | 11 mẫu dựng sẵn (chào mừng, newsletter, flash sale, xác nhận đơn hàng, đặt lại mật khẩu, hoá đơn...). Lưu template riêng, đổi tên, nhân bản, tìm kiếm, nhập / xuất JSON. |
| 🔤 **Biến động** | Merge tag kiểu Liquid: `{{ contact.first_name \| default: "bạn" }}`, kèm filter ngày, tiền tệ, số, viết hoa. |
| 📱 **Preview responsive** | Chuyển Desktop / Mobile, xem trước tiêu đề và preview text như trong hộp thư. |
| ✅ **Kiểm tra trước khi gửi** | Audit link hỏng, ảnh thiếu alt, dung lượng, khả năng đọc. |
| 📤 **Xuất mọi định dạng** | HTML inline CSS, plain text, MJML, AMP for Email, gói ZIP. Nhập lại từ HTML hoặc MJML. |
| 🔌 **Tích hợp CRM** | REST API `/api/v1` cùng SDK Node.js, React, .NET và PHP. |
| 🪶 **Nhẹ** | Bản tải về chạy bằng một tiến trình PHP, khoảng 30 MB RAM, không cần Node hay database. |

## Bắt đầu nhanh

### 1. Dùng bản tải về (không cần cài gì ngoài PHP)

```sh
# Linux / macOS
curl -LO https://github.com/scoppy9201/mail/releases/latest/download/ommicom-mail.tar.gz
tar -xzf ommicom-mail.tar.gz && cd ommicom-mail
./bin/ommicom                 # mở http://127.0.0.1:8000
```

Windows: tải [`ommicom-mail.zip`](https://github.com/scoppy9201/mail/releases/latest/download/ommicom-mail.zip), giải nén rồi chạy `bin\ommicom.cmd`.

### 2. Cài vào dự án Laravel

```sh
composer require ommicom/mail
```

```php
use Ommicom\MailBuilder\MailBuilder;

$html = MailBuilder::compile($slots);
$text = MailBuilder::plainText($slots);
```

Xem thêm ở [Quickstart](docs/guide/quickstart.md).

### 3. Gọi REST API từ hệ thống khác

```sh
curl -X POST http://127.0.0.1:8000/api/v1/renders \
  -H "Authorization: Bearer $OMMICOM_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"slots":[{"type":"hero","data":{"title":"Xin chào {{ contact.first_name }}"}}],"options":{"text":true}}'
```

| Method | Đường dẫn | Mô tả |
| --- | --- | --- |
| `GET` | `/api/v1/health` | Kiểm tra server |
| `GET` | `/api/v1/slots` | Danh sách block và các trường |
| `POST` | `/api/v1/previews` | HTML preview cho editor |
| `POST` | `/api/v1/renders` | Document → `{ html, text }` 🔒 |
| `POST` | `/api/v1/audits` | Báo cáo kiểm tra trước khi gửi 🔒 |
| `GET` `POST` | `/api/v1/templates` | Danh sách / lưu template 🔒 |
| `GET` `PATCH` `DELETE` | `/api/v1/templates/{id}` | Xem / sửa / xoá template 🔒 |
| `POST` | `/api/v1/templates/{id}/duplicates` | Nhân bản template 🔒 |

🔒 Cần `Authorization: Bearer <key>` khi đặt `OMMICOM_API_KEY` trong `apps/api/.env`.

## SDK

| Ngôn ngữ | Gói | Thư mục |
| --- | --- | --- |
| Node.js / Bun / Deno | `@ommicom/mail` | [`sdks/node`](sdks/node) |
| React | `@ommicom/mail-react` | [`sdks/react`](sdks/react) |
| .NET 8+ | `Ommicom.Mail` | [`sdks/dotnet`](sdks/dotnet) |
| PHP (ngoài Laravel) | `ommicom/mail-client` | [`sdks/php`](sdks/php) |

> Các SDK chưa được đăng lên npm, NuGet hay Packagist; hiện dùng trực tiếp từ thư mục `sdks/`.

## Phát triển

Cần PHP 8.3+, Composer và Node.js 18+.

```sh
composer install
npm --prefix apps/web install

php apps/api/artisan serve       # API:          http://127.0.0.1:8000/api/v1
npm --prefix apps/web run dev    # Web + editor: http://127.0.0.1:5173
```

<details>
<summary><b>Cấu trúc thư mục</b></summary>

```
src/              Package PHP (Ommicom\MailBuilder): compiler, block, audit, merge tag, Filament field
config/           mail-builder.php
resources/
  views/          Blade template của các block
  js/editor/      Editor kéo thả <ommicom-mail-editor> (JS thuần)
  dist/           Bản build của editor
apps/
  api/            REST API /api/v1 (Laravel)
  web/            Trang giới thiệu, Docs, Changelog, Download và editor (Vue 3)
sdks/             Node.js, React, .NET, PHP
docs/guide/       Tài liệu, hiển thị ở /docs
bin/              Lệnh chạy bản tải về
workbench/        Trang demo khi phát triển package (Vue 3)
tests/            Pest và test editor
```

</details>

<details>
<summary><b>Chạy test</b></summary>

```sh
composer test                          # Pest
vendor/bin/pint --test                 # code style
npm run test:js                        # editor
node scripts/build-editor.mjs --check  # bản build editor đã cập nhật
```

</details>

## Đóng góp

Mọi đóng góp đều được hoan nghênh. Đọc [CONTRIBUTING](.github/CONTRIBUTING.md) và [Code of Conduct](.github/CODE_OF_CONDUCT.md) trước khi mở pull request. Lỗi bảo mật xin báo riêng theo [SECURITY](.github/SECURITY.md).

## Giấy phép

[MIT](LICENSE.md) © Mạnh Hưng
