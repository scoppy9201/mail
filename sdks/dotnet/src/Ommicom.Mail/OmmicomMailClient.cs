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
                var problem = await response.Content.ReadFromJsonAsync<ErrorBody>(Json, cancellationToken).ConfigureAwait(false);
                throw new OmmicomException(problem?.Message ?? $"Request failed with status {(int)response.StatusCode}", (int)response.StatusCode, problem?.Errors);
            }
            return (await response.Content.ReadFromJsonAsync<T>(Json, cancellationToken))!;
        }
    }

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
