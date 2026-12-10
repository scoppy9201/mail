using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Ommicom.Mail;

/// <summary>Client for the Ommicom Mail HTTP API (<c>/api/v1</c>).</summary>
/// <example>
/// <code>
/// var mail = new OmmicomMailClient(new HttpClient(), new OmmicomOptions { ApiKey = "..." });
/// var result = await mail.RenderAsync(new EmailDocument
/// {
///     Subject = "Welcome",
///     Slots = { Slot.Hero(new { title = "Hi there" }), Slot.Footer(new { company_name = "Ommicom" }) },
/// }, text: true);
/// </code>
/// </example>
public sealed class OmmicomMailClient
{
    internal static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };

    private readonly HttpClient _http;
    private readonly Uri _base;

    public OmmicomMailClient(HttpClient http, OmmicomOptions? options = null)
    {
        options ??= new OmmicomOptions();
        _http = http;
        _base = new Uri(options.BaseUrl.TrimEnd('/') + "/api/v1/");
        if (!string.IsNullOrEmpty(options.ApiKey))
        {
            _http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", options.ApiKey);
        }
    }

    /// <summary>Compile a document to inlined, Outlook-safe HTML, and optionally a plain-text fallback.</summary>
    public async Task<RenderResult> RenderAsync(EmailDocument document, bool text = false, CancellationToken cancellationToken = default)
    {
        var body = new Dictionary<string, object?>
        {
            ["subject"] = document.Subject,
            ["preview_text"] = document.PreviewText,
            ["theme"] = document.Theme,
            ["slots"] = document.Slots,
            ["context"] = document.Context,
            ["options"] = new { text },
        };
        return await SendAsync<RenderResult>(HttpMethod.Post, "renders", body, cancellationToken);
    }

    /// <summary>Run the pre-send checks and get a 0–100 score.</summary>
    public Task<AuditReport> AuditAsync(EmailDocument document, CancellationToken cancellationToken = default) =>
        SendAsync<AuditReport>(HttpMethod.Post, "audits", document, cancellationToken);

    // Templates ------------------------------------------------------------------------------------------------

    /// <summary>Saved templates, newest first, without their documents.</summary>
    public async Task<List<Template>> ListTemplatesAsync(string? query = null, CancellationToken cancellationToken = default) =>
        (await SendAsync<DataOf<List<Template>>>(HttpMethod.Get, "templates" + (string.IsNullOrEmpty(query) ? "" : "?q=" + Uri.EscapeDataString(query)), null, cancellationToken)).Data;

    public async Task<Template> GetTemplateAsync(string id, CancellationToken cancellationToken = default) =>
        (await SendAsync<DataOf<Template>>(HttpMethod.Get, "templates/" + Uri.EscapeDataString(id), null, cancellationToken)).Data;

    /// <summary>Save a template. Fires the <c>template.created</c> webhook.</summary>
    public async Task<Template> CreateTemplateAsync(string name, EmailDocument document, string? category = null, string? description = null, CancellationToken cancellationToken = default) =>
        (await SendAsync<DataOf<Template>>(HttpMethod.Post, "templates", new { name, document, category, description }, cancellationToken)).Data;

    /// <summary>Change a template's name, category, description or document. Fires <c>template.updated</c>.</summary>
    public async Task<Template> UpdateTemplateAsync(string id, string? name = null, EmailDocument? document = null, string? category = null, string? description = null, CancellationToken cancellationToken = default) =>
        (await SendAsync<DataOf<Template>>(HttpMethod.Patch, "templates/" + Uri.EscapeDataString(id), new { name, document, category, description }, cancellationToken)).Data;

    public Task DeleteTemplateAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync<object?>(HttpMethod.Delete, "templates/" + Uri.EscapeDataString(id), null, cancellationToken);

    // Brand, sending, inbox previews -----------------------------------------------------------------------------

    public async Task<Brand> GetBrandAsync(CancellationToken cancellationToken = default) =>
        (await SendAsync<BrandOf>(HttpMethod.Get, "brand", null, cancellationToken)).Brand;

    public async Task<Brand> SaveBrandAsync(Brand brand, CancellationToken cancellationToken = default) =>
        (await SendAsync<BrandOf>(HttpMethod.Put, "brand", brand, cancellationToken)).Brand;

    /// <summary>Send a test email (up to 5 addresses) of a document or a saved template, "[Test]" before the subject.</summary>
    public async Task<SendResult> SendTestAsync(IEnumerable<string> to, EmailDocument? document = null, string? templateId = null, Dictionary<string, object>? context = null, CancellationToken cancellationToken = default) =>
        (await SendAsync<DataOf<SendResult>>(HttpMethod.Post, "sends", new { to = to.ToList(), document, template_id = templateId, context }, cancellationToken)).Data;

    /// <summary>The email as Apple Mail, Gmail, Outlook and phones show it, worked out by the server.</summary>
    public async Task<List<InboxPreview>> InboxPreviewsAsync(EmailDocument document, CancellationToken cancellationToken = default) =>
        (await SendAsync<DataOf<List<InboxPreview>>>(HttpMethod.Post, "inbox-previews", document, cancellationToken)).Data;

    // Webhooks (admin scope) -----------------------------------------------------------------------------------

    /// <summary>Register a webhook. Keep <see cref="Webhook.Secret"/>: it is only returned here.</summary>
    public async Task<Webhook> CreateWebhookAsync(string url, IEnumerable<string>? events = null, CancellationToken cancellationToken = default) =>
        (await SendAsync<DataOf<Webhook>>(HttpMethod.Post, "webhooks", new { url, events = (events ?? new[] { "*" }).ToList() }, cancellationToken)).Data;

    public Task DeleteWebhookAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync<object?>(HttpMethod.Delete, "webhooks/" + Uri.EscapeDataString(id), null, cancellationToken);

    /// <summary>
    /// Check a webhook from Ommicom: <paramref name="signature"/> is the <c>X-Ommicom-Signature</c> header and
    /// <paramref name="body"/> the raw request body. Returns the payload, or throws <see cref="OmmicomException"/>.
    /// </summary>
    public static WebhookPayload VerifyWebhook(string secret, string? signature, string body, int toleranceSeconds = 300)
    {
        var match = System.Text.RegularExpressions.Regex.Match(signature ?? "", "^t=(\\d+),v1=([0-9a-f]{64})$");
        if (!match.Success)
        {
            throw new OmmicomException("Missing or malformed X-Ommicom-Signature header.", 400);
        }

        if (!long.TryParse(match.Groups[1].Value, System.Globalization.NumberStyles.None, System.Globalization.CultureInfo.InvariantCulture, out var time)
            || Math.Abs(DateTimeOffset.UtcNow.ToUnixTimeSeconds() - time) > toleranceSeconds)
        {
            throw new OmmicomException("The webhook signature is too old.", 400);
        }

        using var hmac = new System.Security.Cryptography.HMACSHA256(System.Text.Encoding.UTF8.GetBytes(secret));
        var expected = hmac.ComputeHash(System.Text.Encoding.UTF8.GetBytes(match.Groups[1].Value + "." + body));
        var given = Convert.FromHexString(match.Groups[2].Value);
        if (!System.Security.Cryptography.CryptographicOperations.FixedTimeEquals(expected, given))
        {
            throw new OmmicomException("The webhook signature does not match.", 400);
        }

        return JsonSerializer.Deserialize<WebhookPayload>(body, Json)!;
    }

    /// <summary>True when the server answers.</summary>
    public async Task<bool> HealthAsync(CancellationToken cancellationToken = default)
    {
        try
        {
            var result = await SendAsync<JsonElement>(HttpMethod.Get, "health", null, cancellationToken);
            return result.TryGetProperty("status", out var status) && status.GetString() == "ok";
        }
        catch (OmmicomException)
        {
            return false;
        }
    }

    private async Task<T> SendAsync<T>(HttpMethod method, string path, object? body, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(method, new Uri(_base, path));
        if (body is not null)
        {
            request.Content = JsonContent.Create(body, body.GetType(), options: Json);
        }

        HttpResponseMessage response;
        try
        {
            response = await _http.SendAsync(request, cancellationToken);
        }
        catch (HttpRequestException ex)
        {
            throw new OmmicomException($"Cannot reach Ommicom at {_base}: {ex.Message}", 0);
        }

        using (response)
        {
            if (!response.IsSuccessStatusCode)
            {
                ErrorBody? problem = null;
                try
                {
                    problem = await response.Content.ReadFromJsonAsync<ErrorBody>(Json, cancellationToken).ConfigureAwait(false);
                }
                catch (JsonException)
                {
                    // Not JSON, e.g. an HTML error page from a proxy.
                }
                throw new OmmicomException(problem?.Message ?? $"Request failed with status {(int)response.StatusCode}", (int)response.StatusCode, problem?.Errors);
            }
            if (response.StatusCode == System.Net.HttpStatusCode.NoContent)
            {
                return default!;
            }
            return (await response.Content.ReadFromJsonAsync<T>(Json, cancellationToken))!;
        }
    }

    private sealed record DataOf<T>(T Data);

    private sealed record BrandOf(Brand Brand);

    private sealed record ErrorBody(string? Message, Dictionary<string, string[]>? Errors);
}

public sealed class OmmicomOptions
{
    /// <summary>Where the Ommicom server runs. Default <c>http://127.0.0.1:8000</c>.</summary>
    public string BaseUrl { get; set; } = "http://127.0.0.1:8000";

    /// <summary>Sent as <c>Authorization: Bearer</c> when the server sets OMMICOM_API_KEY.</summary>
    public string? ApiKey { get; set; }
}

public sealed class EmailDocument
{
    public string? Subject { get; set; }
    public string? PreviewText { get; set; }
    public Dictionary<string, object>? Theme { get; set; }
    public List<Slot> Slots { get; set; } = new();

    /// <summary>One recipient's merge-tag values. Set it to render or audit the email for that recipient.</summary>
    public Dictionary<string, object>? Context { get; set; }
}

/// <summary>One block of the email. <c>Data</c> uses the block's snake_case field names.</summary>
/// <summary><c>Visibility</c> is <c>{ field, operator, value }</c>; <c>Repeat</c> is <c>{ each, as }</c>.</summary>
public sealed record Slot(string Type, object? Data = null, object? Visibility = null, object? Repeat = null)
{
    public static Slot Header(object data) => new("header", data);
    public static Slot Hero(object data) => new("hero", data);
    public static Slot Text(string html) => new("body_text", new { content = html });
    public static Slot Button(string text, string url) => new("button", new { text, url });
    public static Slot Features(object data) => new("features", data);
    public static Slot Divider() => new("divider", new { });
    public static Slot Footer(object data) => new("footer", data);
}

public sealed record Template(string Id, string Name, string Category, string Description, EmailDocument? Document, string CreatedAt, string UpdatedAt);

public sealed class Brand
{
    public string? Name { get; set; }
    public string? LogoUrl { get; set; }
    public Dictionary<string, string>? Company { get; set; }
    public Dictionary<string, string>? Theme { get; set; }
}

/// <summary><c>Transport</c> is outbox, smtp, ses, mailgun or postmark; <c>File</c> is the .eml name for the outbox.</summary>
public sealed record SendResult(string Transport, string? MessageId, string? File, List<string> To);

public sealed record InboxPreview(string Id, string Name, string Engine, int Width, string Html, List<string> Notes);

public sealed record Webhook(string Id, string Url, List<string> Events, string? CreatedAt, string? Secret);

public sealed record WebhookPayload(string Id, string Event, string CreatedAt, JsonElement Data);

public sealed record RenderResult(string Html, string? Text);

public sealed record AuditCheck(string Id, string Title, string Status, string Message, string? Recommendation);

public sealed record AuditReport(int Score, string Status, int HtmlSizeBytes, List<AuditCheck> Checks);

/// <summary>Any non-2xx response. <see cref="Errors"/> holds field errors such as <c>slots.0.type</c>.</summary>
public sealed class OmmicomException : Exception
{
    public OmmicomException(string message, int status, Dictionary<string, string[]>? errors = null) : base(message)
    {
        Status = status;
        Errors = errors ?? new();
    }

    public int Status { get; }
    public Dictionary<string, string[]> Errors { get; }
}
