// Dependency-free tests: a fake HTTP handler stands in for the server.
using System.Net;
using System.Text;
using System.Text.Json;
using Ommicom.Mail;

var failures = 0;
async Task Test(string name, Func<Task> body)
{
    try { await body(); Console.WriteLine($"ok   {name}"); }
    catch (Exception ex) { failures++; Console.WriteLine($"FAIL {name}: {ex.Message}"); }
}
void Assert(bool condition, string message) { if (!condition) throw new Exception(message); }

await Test("render sends snake_case JSON with the API key", async () =>
{
    var handler = new FakeHandler(HttpStatusCode.OK, """{"html":"<html>ok</html>","text":"ok"}""");
    var client = new OmmicomMailClient(new HttpClient(handler), new OmmicomOptions { BaseUrl = "http://x/", ApiKey = "secret" });

    var result = await client.RenderAsync(new EmailDocument
    {
        Subject = "Hi",
        PreviewText = "Pre",
        Slots = { Slot.Hero(new { title = "Hello" }), Slot.Button("Go", "https://x.y") },
    }, text: true);

    Assert(result.Html == "<html>ok</html>" && result.Text == "ok", "result");
    Assert(handler.Uri == "http://x/api/v1/renders", $"uri {handler.Uri}");
    Assert(handler.Auth == "Bearer secret", $"auth {handler.Auth}");
    using var json = JsonDocument.Parse(handler.Body!);
    Assert(json.RootElement.GetProperty("preview_text").GetString() == "Pre", "preview_text");
    Assert(json.RootElement.GetProperty("slots")[1].GetProperty("type").GetString() == "button", "slot type");
    Assert(json.RootElement.GetProperty("slots")[1].GetProperty("data").GetProperty("url").GetString() == "https://x.y", "slot data");
    Assert(json.RootElement.GetProperty("options").GetProperty("text").GetBoolean(), "options.text");
});

await Test("render sends the context with its keys as given, and block rules", async () =>
{
    var handler = new FakeHandler(HttpStatusCode.OK, """{"html":"x","text":null}""");
    var client = new OmmicomMailClient(new HttpClient(handler));

    await client.RenderAsync(new EmailDocument
    {
        Slots = { new Slot("body_text", new { content = "{{ item.name }}" }, Visibility: new { field = "contact.plan", @operator = "equals", value = "pro" }, Repeat: new { each = "cart.items" }) },
        Context = new() { ["contact"] = new Dictionary<string, object> { ["firstName"] = "Alex" } },
    });

    using var json = JsonDocument.Parse(handler.Body!);
    Assert(json.RootElement.GetProperty("context").GetProperty("contact").GetProperty("firstName").GetString() == "Alex", "context keys untouched");
    Assert(json.RootElement.GetProperty("slots")[0].GetProperty("repeat").GetProperty("each").GetString() == "cart.items", "repeat");
    Assert(json.RootElement.GetProperty("slots")[0].GetProperty("visibility").GetProperty("operator").GetString() == "equals", "visibility");
});

await Test("validation errors become OmmicomException", async () =>
{
    var handler = new FakeHandler((HttpStatusCode)422, """{"message":"Bad block","errors":{"slots.0.type":["Bad block"]}}""");
    var client = new OmmicomMailClient(new HttpClient(handler));
    try
    {
        await client.RenderAsync(new EmailDocument { Slots = { new Slot("nope") } });
        throw new Exception("expected an exception");
    }
    catch (OmmicomException ex)
    {
        Assert(ex.Status == 422 && ex.Message == "Bad block", "status/message");
        Assert(ex.Errors["slots.0.type"][0] == "Bad block", "errors");
    }
});

await Test("audit parses the report", async () =>
{
    var handler = new FakeHandler(HttpStatusCode.OK, """{"score":90,"status":"warning","html_size_bytes":1200,"checks":[{"id":"subject_line","title":"Subject line","status":"pass","message":"ok","recommendation":null}]}""");
    var report = await new OmmicomMailClient(new HttpClient(handler)).AuditAsync(new EmailDocument());
    Assert(report.Score == 90 && report.HtmlSizeBytes == 1200 && report.Checks[0].Id == "subject_line", "report");
});

await Test("templates, test sends and webhooks use the right endpoints and shapes", async () =>
{
    var handler = new FakeHandler(HttpStatusCode.OK, """{"data":{"id":"t1","name":"A","category":"Saved","description":"","document":{"slots":[]},"created_at":"x","updated_at":"x"}}""");
    var client = new OmmicomMailClient(new HttpClient(handler));
    var template = await client.CreateTemplateAsync("A", new EmailDocument { Slots = { Slot.Hero(new { title = "Hi" }) } });
    Assert(template.Id == "t1" && handler.Uri!.EndsWith("/api/v1/templates"), $"create {handler.Uri}");
    using (var json = JsonDocument.Parse(handler.Body!))
    {
        Assert(json.RootElement.GetProperty("document").GetProperty("slots")[0].GetProperty("type").GetString() == "hero", "document");
    }

    var send = new FakeHandler(HttpStatusCode.Accepted, """{"data":{"transport":"outbox","message_id":"m","file":"a.eml","to":["a@b.co"]}}""");
    var result = await new OmmicomMailClient(new HttpClient(send)).SendTestAsync(new[] { "a@b.co" }, templateId: "t1");
    Assert(result.Transport == "outbox" && result.File == "a.eml", "send result");
    Assert(send.Body!.Contains("\"template_id\":\"t1\"") && send.Body.Contains("\"to\":[\"a@b.co\"]"), $"send body {send.Body}");

    var deleted = new FakeHandler(HttpStatusCode.NoContent, "");
    await new OmmicomMailClient(new HttpClient(deleted)).DeleteTemplateAsync("t1");
    Assert(deleted.Uri!.EndsWith("/api/v1/templates/t1"), "delete");
});

await Test("VerifyWebhook accepts a good signature and refuses a wrong one", () =>
{
    var body = """{"id":"evt_1","event":"template.updated","created_at":"now","data":{"template":{"id":"t1"}}}""";
    var t = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
    string Sign(string secret)
    {
        using var hmac = new System.Security.Cryptography.HMACSHA256(Encoding.UTF8.GetBytes(secret));
        return $"t={t},v1=" + Convert.ToHexString(hmac.ComputeHash(Encoding.UTF8.GetBytes($"{t}.{body}"))).ToLowerInvariant();
    }

    var payload = OmmicomMailClient.VerifyWebhook("s", Sign("s"), body);
    Assert(payload.Event == "template.updated" && payload.Data.GetProperty("template").GetProperty("id").GetString() == "t1", "payload");
    try { OmmicomMailClient.VerifyWebhook("s", Sign("other"), body); throw new Exception("expected an exception"); }
    catch (OmmicomException ex) { Assert(ex.Message.Contains("does not match"), ex.Message); }
    return Task.CompletedTask;
});

Console.WriteLine(failures == 0 ? "All tests passed." : $"{failures} test(s) failed.");
return failures == 0 ? 0 : 1;

sealed class FakeHandler(HttpStatusCode status, string response) : HttpMessageHandler
{
    public string? Uri, Auth, Body;
    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        Uri = request.RequestUri?.ToString();
        Auth = request.Headers.Authorization?.ToString();
        Body = request.Content is null ? null : await request.Content.ReadAsStringAsync(cancellationToken);
        return new HttpResponseMessage(status) { Content = new StringContent(response, Encoding.UTF8, "application/json") };
    }
}
