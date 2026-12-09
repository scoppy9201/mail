`Ommicom.Mail` is a client for .NET 8 and later. Use it from ASP.NET Core, workers or console apps.

## Install

```bash
dotnet add package Ommicom.Mail
```

## Render an email

```csharp
using Ommicom.Mail;

var mail = new OmmicomMailClient(new HttpClient(), new OmmicomOptions
{
    BaseUrl = "http://127.0.0.1:8000",
    ApiKey = Environment.GetEnvironmentVariable("OMMICOM_API_KEY"),
});

var result = await mail.RenderAsync(new EmailDocument
{
    Subject = "Welcome aboard",
    Slots =
    {
        Slot.Header(new { brand_name = "Ommicom" }),
        Slot.Hero(new { title = "Hi there" }),
        Slot.Text("<p>Your workspace is ready.</p>"),
        Slot.Footer(new { company_name = "Ommicom" }),
    },
}, text: true);

// result.Html, result.Text → send with MailKit or SmtpClient
```

## ASP.NET Core

```csharp
builder.Services.AddHttpClient<OmmicomMailClient>();
builder.Services.AddSingleton(new OmmicomOptions { BaseUrl = builder.Configuration["Ommicom:BaseUrl"]! });
```

## Methods

| Method | Endpoint |
| --- | --- |
| `RenderAsync(doc, text)` | `POST /api/v1/renders` |
| `AuditAsync(doc)` | `POST /api/v1/audits` |
| `HealthAsync()` | `GET /api/v1/health` |

Errors throw `OmmicomException` with `Status` and `Errors`.
