using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace IamNutrition.Tests;

/// <summary>Product pages and testimonials: nothing is public until the team wrote it and switched it on.</summary>
public sealed class SheetsAndTestimonialsTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private async Task<HttpClient> SignInAsync(string? email = null)
    {
        var c = factory.NewClient();
        if (email is null)
        {
            email = $"s{Guid.NewGuid():N}@test.local";
            (await c.PostAsJsonAsync("/api/auth/register", new { email, password = "AdminPass123" })).EnsureSuccessStatusCode();
        }
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password = "AdminPass123" })).EnsureSuccessStatusCode();
        return c;
    }

    private static async Task<bool> HasSheetAsync(HttpClient c, string id) => (await c.GetFromJsonAsync<JsonElement>("/api/shop/catalog"))
        .GetProperty("products").EnumerateArray().First(p => p.GetProperty("id").GetString() == id).GetProperty("hasSheet").GetBoolean();

    private sealed record Sheet(string? Description, string? Ingredients = null, string? Directions = null, string? Warnings = null, string? Npn = null, bool On = false);

    [Fact]
    public async Task A_product_page_is_public_only_when_written_and_switched_on()
    {
        var anon = factory.NewClient();
        const string url = "/api/admin/shop/products/creatine/sheet", page = "/api/shop/products/creatine";
        Assert.False(await HasSheetAsync(anon, "creatine"));
        Assert.Equal(HttpStatusCode.NotFound, (await anon.GetAsync(page)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anon.PutAsJsonAsync(url, new Sheet("Texte"))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await (await SignInAsync()).PutAsJsonAsync(url, new Sheet("Texte"))).StatusCode);

        var admin = await SignInAsync("admin@test.local");
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync(url, new Sheet("  ", On: true))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync(url, new Sheet("Texte", Npn: "1234"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync(url, new Sheet(new string('a', 2001)))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.PutAsJsonAsync("/api/admin/shop/products/inconnu/sheet", new Sheet("Texte"))).StatusCode);

        // A draft stays private.
        (await admin.PutAsJsonAsync(url, new Sheet("Poudre sans saveur.\nSe mélange à l'eau.", "Créatine monohydrate", Npn: "8000 1234"))).EnsureSuccessStatusCode();
        Assert.False(await HasSheetAsync(anon, "creatine"));
        Assert.Equal(HttpStatusCode.NotFound, (await anon.GetAsync(page)).StatusCode);

        (await admin.PutAsJsonAsync(url, new Sheet("Poudre sans saveur.\nSe mélange à l'eau.", "Créatine monohydrate", " ", null, "8000 1234", true))).EnsureSuccessStatusCode();
        Assert.True(await HasSheetAsync(anon, "creatine"));
        var s = await anon.GetFromJsonAsync<JsonElement>(page);
        Assert.Contains("\n", s.GetProperty("description").GetString());
        Assert.Equal("80001234", s.GetProperty("npn").GetString());
        Assert.Equal(JsonValueKind.Null, s.GetProperty("directions").ValueKind);

        // Editing the price or the name leaves the page as it is; a product off sale has no page.
        object Edit(bool active) => new { name = "Créatine", brand = "XPN", format = (string?)null, priceCents = (long?)null, imageUrl = (string?)null, isActive = active };
        (await admin.PutAsJsonAsync("/api/admin/shop/products/creatine", Edit(false))).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound, (await anon.GetAsync(page)).StatusCode);
        (await admin.PutAsJsonAsync("/api/admin/shop/products/creatine", Edit(true))).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.OK, (await anon.GetAsync(page)).StatusCode);
    }

    [Fact]
    public async Task A_testimonial_needs_consent_and_leaves_no_name_in_the_log()
    {
        var anon = factory.NewClient();
        var name = $"Julie {Guid.NewGuid():N}"[..20];
        object T(bool consent, bool on, string text = "L'épicerie est faite en dix minutes.") => new { name, detail = "Membre", text, consent, isPublished = on };
        async Task<string> PublicAsync() => await anon.GetStringAsync("/api/testimonials");
        Assert.Equal("[]", await PublicAsync());
        Assert.Equal(HttpStatusCode.Forbidden, (await (await SignInAsync()).GetAsync("/api/admin/testimonials")).StatusCode);

        var admin = await SignInAsync("admin@test.local");
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PostAsJsonAsync("/api/admin/testimonials", T(false, true))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PostAsJsonAsync("/api/admin/testimonials", T(true, true, "Court"))).StatusCode);
        var created = await admin.PostAsJsonAsync("/api/admin/testimonials", T(true, false));
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var url = $"/api/admin/testimonials/{(await created.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetString()}";
        Assert.Equal("[]", await PublicAsync());

        (await admin.PutAsJsonAsync(url, T(true, true))).EnsureSuccessStatusCode();
        var shown = JsonDocument.Parse(await PublicAsync()).RootElement;
        Assert.Equal(name, shown[0].GetProperty("name").GetString());
        Assert.False(shown[0].TryGetProperty("consent", out _));
        // Consent withdrawn: it cannot stay published.
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync(url, T(false, true))).StatusCode);

        // Order, then deleted for good.
        var second = await (await admin.PostAsJsonAsync("/api/admin/testimonials", T(true, true, "Un deuxième témoignage."))).Content.ReadFromJsonAsync<JsonElement>();
        (await admin.PutAsJsonAsync("/api/admin/testimonials/order", new { ids = new[] { second.GetProperty("id").GetString() } })).EnsureSuccessStatusCode();
        Assert.Equal("Un deuxième témoignage.", JsonDocument.Parse(await PublicAsync()).RootElement[0].GetProperty("text").GetString());
        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync(url)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync($"/api/admin/testimonials/{second.GetProperty("id").GetString()}")).StatusCode);
        Assert.Equal("[]", await PublicAsync());
        Assert.DoesNotContain(name, await admin.GetStringAsync("/api/admin/audit"));
    }
}
