using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using IamNutrition.Api.Shop;
using Microsoft.Extensions.Logging.Abstractions;

namespace IamNutrition.Tests;

/// <summary>Paid shop orders: what the team sees to ship them, what the buyer sees again, and the emails after a payment.</summary>
public sealed class ShopOrdersTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static ShopOrder Order(string id, string email = "julie.tremblay@exemple.com") => new(id, DateTimeOffset.UtcNow, null, "Julie Tremblay", email,
        new QuickAddress("Julie Tremblay", "12, rue des Érables", null, "Québec", "QC", "G1R 2B5", "CA"),
        [new OrderLine("Protéine", 2)], 11998, 1200, 1976, 15174, "https://pay.stripe.test/receipt", null, false);

    private async Task<HttpClient> AdminAsync()
    {
        var admin = factory.NewClient();
        (await admin.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email = "admin@test.local", password = "AdminPass123" })).EnsureSuccessStatusCode();
        return admin;
    }

    [Fact]
    public async Task Admin_lists_paid_orders_and_marks_them_shipped()
    {
        var id = $"cs_test_{Guid.NewGuid():N}";
        factory.Shop.Paid.Add(Order(id));

        // The delivery name and address are for the admin only.
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.NewClient().GetAsync("/api/admin/shop/orders")).StatusCode);
        var member = factory.NewClient();
        var email = $"o{Guid.NewGuid():N}@test.local";
        (await member.PostAsJsonAsync("/api/auth/register", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        (await member.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Forbidden, (await member.GetAsync("/api/admin/shop/orders")).StatusCode);

        var admin = await AdminAsync();
        var list = await admin.GetFromJsonAsync<JsonElement>("/api/admin/shop/orders");
        var row = list.EnumerateArray().Single(o => o.GetProperty("id").GetString() == id);
        Assert.Equal("G1R 2B5", row.GetProperty("shipping").GetProperty("postalCode").GetString());
        Assert.Equal(15174, row.GetProperty("totalCents").GetInt64());
        Assert.Equal(JsonValueKind.Null, row.GetProperty("shippedAt").ValueKind);

        // Shipped, then not after all; an unknown order is refused.
        var shipped = await (await admin.PutAsJsonAsync($"/api/admin/shop/orders/{id}/shipped", new { shipped = true })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(JsonValueKind.String, shipped.GetProperty("shippedAt").ValueKind);
        var undone = await (await admin.PutAsJsonAsync($"/api/admin/shop/orders/{id}/shipped", new { shipped = false })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(JsonValueKind.Null, undone.GetProperty("shippedAt").ValueKind);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.PutAsJsonAsync("/api/admin/shop/orders/cs_test_inconnue/shipped", new { shipped = true })).StatusCode);

        // The action log names the order by the end of its id and its amount, never by the buyer.
        var audit = (await admin.GetFromJsonAsync<JsonElement>("/api/admin/audit")).GetRawText();
        Assert.Contains("shop.order.shipped", audit);
        Assert.DoesNotContain("Tremblay", audit);
        Assert.DoesNotContain("julie.tremblay", audit);
    }

    [Fact]
    public async Task Thank_you_page_reads_the_order_by_its_session_with_the_email_partly_hidden()
    {
        var id = $"cs_test_{Guid.NewGuid():N}";
        factory.Shop.Paid.Add(Order(id));
        var anon = factory.NewClient();
        var r = await anon.GetFromJsonAsync<JsonElement>($"/api/shop/receipt?session={id}");
        Assert.Equal((11998, 1200, 1976, 15174), (r.GetProperty("subtotalCents").GetInt64(), r.GetProperty("shippingCents").GetInt64(), r.GetProperty("taxCents").GetInt64(), r.GetProperty("totalCents").GetInt64()));
        Assert.Equal("Protéine", r.GetProperty("lines")[0].GetProperty("name").GetString());
        Assert.Equal("j•••@exemple.com", r.GetProperty("email").GetString());
        // No email provider here: the page must not promise a confirmation by email.
        Assert.False(r.GetProperty("confirmationByEmail").GetBoolean());
        // No address, no name: this page is reached by a link.
        Assert.DoesNotContain("Érables", r.GetRawText());
        Assert.DoesNotContain("Tremblay", r.GetRawText());
        // Only a checkout session of ours.
        Assert.Equal(HttpStatusCode.NotFound, (await anon.GetAsync("/api/shop/receipt?session=cs_test_inconnue")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await anon.GetAsync("/api/shop/receipt?session=in_test_facture")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await anon.GetAsync("/api/shop/receipt")).StatusCode);
    }

    [Fact]
    public async Task A_paid_order_is_confirmed_to_the_buyer_and_announced_to_the_team_once()
    {
        var id = $"cs_test_{Guid.NewGuid():N}";
        var buyer = $"acheteur-{Guid.NewGuid():N}@exemple.com";
        var gateway = new TestShopGateway();
        gateway.Paid.Add(Order(id, buyer));
        var emails = new FakeEmail();
        var shop = new ShopOptions { OrdersEmail = "commandes@exemple.com" };

        await ShopOrders.NotifyPaidAsync(id, gateway, emails, shop, "https://site.test", NullLogger.Instance);
        var toBuyer = emails.LastTo(buyer)!;
        Assert.Equal("order-confirmation", toBuyer.Template);
        Assert.Contains("Protéine × 2", toBuyer.Text);
        Assert.Contains("Total : 151,74 $", toBuyer.Text.Replace('\u00a0', ' '));
        Assert.Contains("12, rue des Érables", toBuyer.Text);
        Assert.Contains("G1R 2B5", toBuyer.Html);
        var toTeam = emails.LastTo("commandes@exemple.com")!;
        Assert.Equal("order-team", toTeam.Template);
        Assert.Contains("https://site.test/admin/commandes", toTeam.Text);
        Assert.Equal(2, emails.Sent.Count);

        // Stripe may deliver the same event again: nothing is sent twice.
        await ShopOrders.NotifyPaidAsync(id, gateway, emails, shop, "https://site.test", NullLogger.Instance);
        Assert.Equal(2, emails.Sent.Count);

        // No address for the team: only the buyer is written to. An unknown order: nothing.
        var other = $"cs_test_{Guid.NewGuid():N}";
        gateway.Paid.Add(Order(other, buyer));
        await ShopOrders.NotifyPaidAsync(other, gateway, emails, new ShopOptions(), "https://site.test", NullLogger.Instance);
        Assert.Equal(3, emails.Sent.Count);
        await ShopOrders.NotifyPaidAsync("cs_test_inconnue", gateway, emails, shop, "https://site.test", NullLogger.Instance);
        Assert.Equal(3, emails.Sent.Count);
    }
}
