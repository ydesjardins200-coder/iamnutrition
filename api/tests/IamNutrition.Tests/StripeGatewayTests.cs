using System.Net;
using System.Text;
using System.Text.Json;
using IamNutrition.Api.Billing;
using Stripe;

namespace IamNutrition.Tests;

/// <summary>The real gateway, with Stripe's answers played back over HTTP: long lists are read to the end, and a refusal is not taken for a success.</summary>
public sealed class StripeGatewayTests
{
    private sealed class Replay(Func<HttpMethod, string, IReadOnlyDictionary<string, string>, (int, object)> answer) : HttpMessageHandler
    {
        public List<string> Calls { get; } = [];
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage r, CancellationToken ct)
        {
            var path = r.RequestUri!.AbsolutePath;
            Calls.Add($"{r.Method} {path}");
            var query = r.RequestUri.Query.TrimStart('?').Split('&', StringSplitOptions.RemoveEmptyEntries).Select(x => x.Split('=')).ToDictionary(x => Uri.UnescapeDataString(x[0]), x => Uri.UnescapeDataString(x[1]));
            var (code, body) = answer(r.Method, path, query);
            return Task.FromResult(new HttpResponseMessage((HttpStatusCode)code) { Content = new StringContent(JsonSerializer.Serialize(body), Encoding.UTF8, "application/json") });
        }
    }

    private static (StripeBillingGateway, Replay) Gateway(Func<HttpMethod, string, IReadOnlyDictionary<string, string>, (int, object)> answer)
    {
        var replay = new Replay(answer);
        return (new(new StripeClient("sk_test_replay", httpClient: new SystemNetHttpClient(new HttpClient(replay), maxNetworkRetries: 0))), replay);
    }

    /// <summary>A list served two by two, as Stripe does with starting_after.</summary>
    private static (int, object) Page(IReadOnlyDictionary<string, string> q, string url, params object[] rows)
    {
        string Id(object x) => (string)x.GetType().GetProperty("id")!.GetValue(x)!;
        var from = q.TryGetValue("starting_after", out var after) ? Array.FindIndex(rows, x => Id(x) == after) + 1 : 0;
        return (200, new { @object = "list", url, has_more = from + 2 < rows.Length, data = rows.Skip(from).Take(2).ToArray() });
    }

    private static object Session(string id, string mode, string status = "open") => new { id, @object = "checkout.session", mode, status };
    private static (int, object) Refused(string code = "invalid_request", string? param = null) => (400, new { error = new { type = "invalid_request_error", code, param, message = "non" } });

    [Fact]
    public async Task A_premium_page_behind_many_shop_pages_is_closed_and_the_shops_are_left()
    {
        var (g, replay) = Gateway((m, path, q) => path == "/v1/checkout/sessions"
            ? Page(q, path, Session("cs_1", "payment"), Session("cs_2", "payment"), Session("cs_3", "payment"), Session("cs_4", "subscription"), Session("cs_5", "subscription"))
            : (200, Session(path.Split('/')[4], "subscription", "expired")));
        await g.CloseOpenCheckoutsAsync("cus_1");
        Assert.Equal(["POST /v1/checkout/sessions/cs_4/expire", "POST /v1/checkout/sessions/cs_5/expire"], replay.Calls.Where(c => c.EndsWith("/expire")));
        Assert.DoesNotContain(replay.Calls, c => c.Contains("cs_1"));
        // The list is read to the end before the first change.
        Assert.Equal(3, replay.Calls.TakeWhile(c => c.StartsWith("GET")).Count());
    }

    [Theory]
    [InlineData("complete", false)]
    [InlineData("expired", false)]
    [InlineData("open", true)]
    public async Task A_page_stripe_refuses_to_close_stops_everything_only_if_it_is_still_open(string status, bool stops)
    {
        var (g, _) = Gateway((m, path, q) => path == "/v1/checkout/sessions" ? Page(q, path, Session("cs_1", "subscription"))
            : m == HttpMethod.Get ? (200, Session("cs_1", "subscription", status)) : Refused());
        if (stops) await Assert.ThrowsAsync<StripeException>(() => g.CloseOpenCheckoutsAsync("cus_1"));
        else await g.CloseOpenCheckoutsAsync("cus_1");
    }

    [Fact]
    public async Task Every_ongoing_subscription_and_unpaid_invoice_is_found_past_the_first_page()
    {
        object Sub(string id, string status) => new { id, @object = "subscription", status };
        object Inv(string id) => new { id, @object = "invoice", status = "open" };
        var (g, replay) = Gateway((m, path, q) => path switch
        {
            "/v1/subscriptions" => Page(q, path, Sub("sub_1", "incomplete"), Sub("sub_2", "incomplete_expired"), Sub("sub_3", "past_due")),
            "/v1/invoices" => Page(q, path, Inv("in_1"), Inv("in_2"), Inv("in_3")),
            _ => (200, new { id = path.Split('/')[3], @object = path.Contains("invoices") ? "invoice" : "subscription", status = "void" }),
        });
        Assert.Equal(["sub_3"], (await g.OngoingAsync("cus_1")).Select(s => s.Id));
        await g.CancelAsync("sub_3", now: true);
        Assert.Equal(["POST /v1/invoices/in_1/void", "POST /v1/invoices/in_2/void", "POST /v1/invoices/in_3/void", "DELETE /v1/subscriptions/sub_3"], replay.Calls.Where(c => !c.StartsWith("GET")));
    }

    [Theory]
    [InlineData("same", 0)]
    [InlineData("other", 1)]
    public async Task A_refund_asked_again_with_the_same_number_is_reported_done_not_refused(string alreadyThere, int created)
    {
        var (g, replay) = Gateway((m, path, q) => path switch
        {
            "/v1/refunds" when m == HttpMethod.Get => (200, new { @object = "list", url = path, has_more = false, data = new[] { new { id = "re_1", @object = "refund", amount = 2000, status = "succeeded", metadata = new { request = alreadyThere } } } }),
            "/v1/refunds" => (200, new { id = "re_2", @object = "refund", amount = 5999, status = "succeeded" }),
            _ => (200, new { id = "ch_1", @object = "charge", customer = "cus_1", amount = 7999, amount_refunded = 2000, currency = "cad", status = "succeeded", created = 1798552614 }),
        });
        var row = await g.RefundAsync("cus_1", "ch_1", null, "Demande", "same");
        Assert.Equal(created, replay.Calls.Count(c => c == "POST /v1/refunds"));
        Assert.Equal(created == 0 ? 2000 : 7999, row.RefundedCents);
    }

    [Fact]
    public async Task A_customer_of_the_other_mode_has_nothing_to_charge_but_any_other_error_is_told()
    {
        var (unknown, _) = Gateway((_, _, _) => Refused("resource_missing", "customer"));
        Assert.Empty(await unknown.OngoingAsync("cus_test"));
        await unknown.CloseOpenCheckoutsAsync("cus_test");
        await unknown.VoidUnpaidAsync("cus_test");
        var (broken, _) = Gateway((_, _, _) => Refused());
        await Assert.ThrowsAsync<StripeException>(() => broken.OngoingAsync("cus_1"));
        await Assert.ThrowsAsync<StripeException>(() => broken.VoidUnpaidAsync("cus_1"));
    }
}
