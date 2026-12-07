using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace IamNutrition.Tests;

/// <summary>Google and Apple for the tests: each code stands for what the provider would answer.</summary>
public sealed class FakeExternalIdentity : IExternalIdentity
{
    public Dictionary<string, ExternalUser> Codes { get; } = new();
    public bool Has(string provider) => provider is "google" or "apple";
    public Task<ExternalUser?> RedeemAsync(string provider, string code, CancellationToken ct = default) =>
        Task.FromResult(Codes.TryGetValue(code, out var u) && u.Provider == provider ? u : null);
}

/// <summary>Signing in with Google or Apple: which account opens, and what never does.</summary>
public sealed class ExternalSignInTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private string Code(string provider, string email, bool verified = true, string? subject = null)
    {
        var code = $"code-{Guid.NewGuid():N}";
        factory.External.Codes[code] = new ExternalUser(provider, subject ?? $"sub-{Guid.NewGuid():N}", email, verified);
        return code;
    }
    private static Task<HttpResponseMessage> SignIn(HttpClient c, string provider, string code) => c.PostAsJsonAsync("/api/auth/external", new { provider, code });
    private async Task<bool> ConfirmedAsync(string email)
    {
        using var scope = factory.Services.CreateScope();
        return await scope.ServiceProvider.GetRequiredService<AppDbContext>().Users.Where(u => u.Email == email).Select(u => u.EmailConfirmed).SingleAsync();
    }

    [Fact]
    public async Task A_new_address_gets_an_account_and_the_same_identity_comes_back_to_it()
    {
        var email = $"g{Guid.NewGuid():N}@exemple.com";
        var subject = $"sub-{Guid.NewGuid():N}";
        var c = factory.NewClient();
        var first = await SignIn(c, "google", Code("google", email, subject: subject));
        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        Assert.True((await first.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("created").GetBoolean());
        // Logged in (the session cookie), with the address the provider vouched for already confirmed.
        var me = await c.GetFromJsonAsync<JsonElement>("/api/me");
        Assert.Equal(email, me.GetProperty("email").GetString());
        Assert.True(await ConfirmedAsync(email));

        // Another day, another device: same identity, same account, nothing created.
        var again = await SignIn(factory.NewClient(), "google", Code("google", email, subject: subject));
        Assert.False((await again.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("created").GetBoolean());
        using var scope = factory.Services.CreateScope();
        Assert.Equal(1, await scope.ServiceProvider.GetRequiredService<AppDbContext>().Users.CountAsync(u => u.Email == email));
    }

    [Fact]
    public async Task An_existing_account_is_joined_and_an_unproven_one_loses_its_old_password()
    {
        // An account whose address was confirmed: the provider's identity is added, the password still works.
        var known = $"k{Guid.NewGuid():N}@exemple.com";
        (await factory.NewClient().PostAsJsonAsync("/api/auth/register", new { email = known, password = "Password123" })).EnsureSuccessStatusCode();
        using (var scope = factory.Services.CreateScope())
            await scope.ServiceProvider.GetRequiredService<AppDbContext>().Users.Where(u => u.Email == known).ExecuteUpdateAsync(x => x.SetProperty(u => u.EmailConfirmed, true));
        var joined = await SignIn(factory.NewClient(), "apple", Code("apple", known));
        Assert.False((await joined.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("created").GetBoolean());
        Assert.Equal(HttpStatusCode.OK, (await factory.NewClient().PostAsJsonAsync("/api/auth/login?useCookies=true", new { email = known, password = "Password123" })).StatusCode);

        // An account made with someone's address but never confirmed (it could be anybody's doing): the real owner
        // comes in with the provider, and the password chosen by whoever made it opens nothing any more.
        var squatted = $"s{Guid.NewGuid():N}@exemple.com";
        (await factory.NewClient().PostAsJsonAsync("/api/auth/register", new { email = squatted, password = "Password123" })).EnsureSuccessStatusCode();
        var owner = factory.NewClient();
        Assert.Equal(HttpStatusCode.OK, (await SignIn(owner, "google", Code("google", squatted))).StatusCode);
        Assert.Equal(squatted, (await owner.GetFromJsonAsync<JsonElement>("/api/me")).GetProperty("email").GetString());
        Assert.True(await ConfirmedAsync(squatted));
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.NewClient().PostAsJsonAsync("/api/auth/login?useCookies=true", new { email = squatted, password = "Password123" })).StatusCode);
    }

    [Fact]
    public async Task Nothing_opens_without_the_provider_vouching_for_the_address()
    {
        var c = factory.NewClient();
        // The provider does not vouch for the address: no account, no session.
        var unverified = $"u{Guid.NewGuid():N}@exemple.com";
        Assert.Equal(HttpStatusCode.Unauthorized, (await SignIn(c, "google", Code("google", unverified, verified: false))).StatusCode);
        using (var scope = factory.Services.CreateScope())
            Assert.False(await scope.ServiceProvider.GetRequiredService<AppDbContext>().Users.AnyAsync(u => u.Email == unverified));
        // A code the provider refuses, a code made for the other provider, no code, an unknown provider.
        Assert.Equal(HttpStatusCode.Unauthorized, (await SignIn(c, "google", "code-inconnu")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await SignIn(c, "apple", Code("google", $"x{Guid.NewGuid():N}@exemple.com"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await SignIn(c, "google", "")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await SignIn(c, "facebook", "code")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await c.GetAsync("/api/me")).StatusCode);
        var on = await c.GetFromJsonAsync<JsonElement>("/api/auth/external");
        Assert.True(on.GetProperty("google").GetBoolean() && on.GetProperty("apple").GetBoolean());
    }

    private static string Token(object payload) =>
        "e30." + Convert.ToBase64String(JsonSerializer.SerializeToUtf8Bytes(payload)).TrimEnd('=').Replace('+', '-').Replace('/', '_') + ".signature";

    [Fact]
    public void An_id_token_counts_only_if_made_for_us_by_the_provider_and_still_valid()
    {
        var now = DateTimeOffset.UtcNow;
        var exp = now.AddMinutes(30).ToUnixTimeSeconds();
        string[] google = ["https://accounts.google.com", "accounts.google.com"];
        var ok = ExternalIdentity.ReadIdToken("google", Token(new { iss = "https://accounts.google.com", aud = "notre-client", sub = "123", email = "julie@exemple.com", email_verified = true, exp }), "notre-client", google, now);
        Assert.Equal(new ExternalUser("google", "123", "julie@exemple.com", true), ok);
        // Apple sends "true" as text.
        Assert.True(ExternalIdentity.ReadIdToken("apple", Token(new { iss = "https://appleid.apple.com", aud = "ca.exemple.web", sub = "001", email = "j@privaterelay.appleid.com", email_verified = "true", exp }), "ca.exemple.web", ["https://appleid.apple.com"], now)!.EmailVerified);
        // Made for another app, by someone else, expired, or without an address: nothing.
        Assert.Null(ExternalIdentity.ReadIdToken("google", Token(new { iss = "https://accounts.google.com", aud = "une-autre-app", sub = "123", email = "julie@exemple.com", email_verified = true, exp }), "notre-client", google, now));
        Assert.Null(ExternalIdentity.ReadIdToken("google", Token(new { iss = "https://faux.exemple.com", aud = "notre-client", sub = "123", email = "julie@exemple.com", email_verified = true, exp }), "notre-client", google, now));
        Assert.Null(ExternalIdentity.ReadIdToken("google", Token(new { iss = "https://accounts.google.com", aud = "notre-client", sub = "123", email = "julie@exemple.com", email_verified = true, exp = now.AddMinutes(-1).ToUnixTimeSeconds() }), "notre-client", google, now));
        Assert.Null(ExternalIdentity.ReadIdToken("google", Token(new { iss = "https://accounts.google.com", aud = "notre-client", sub = "123", exp }), "notre-client", google, now));
        Assert.Null(ExternalIdentity.ReadIdToken("google", "pas-un-jeton", "notre-client", google, now));
        // An address the provider does not vouch for is read as such (the route then refuses it).
        Assert.False(ExternalIdentity.ReadIdToken("google", Token(new { iss = "accounts.google.com", aud = "notre-client", sub = "123", email = "julie@exemple.com", email_verified = false, exp }), "notre-client", google, now)!.EmailVerified);
    }

    [Fact]
    public void Apple_client_secret_is_signed_with_the_account_key()
    {
        using var key = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        var apple = new ExternalAuthOptions.AppleAuth { ServicesId = "ca.exemple.web", TeamId = "TEAM123456", KeyId = "KEY1234567", PrivateKey = key.ExportPkcs8PrivateKeyPem() };
        var now = DateTimeOffset.UtcNow;
        var parts = ExternalIdentity.AppleClientSecret(apple, now).Split('.');
        Assert.Equal(3, parts.Length);
        static byte[] D(string s) { s = s.Replace('-', '+').Replace('_', '/'); return Convert.FromBase64String(s.PadRight(s.Length + (4 - s.Length % 4) % 4, '=')); }
        Assert.True(key.VerifyData(Encoding.ASCII.GetBytes($"{parts[0]}.{parts[1]}"), D(parts[2]), HashAlgorithmName.SHA256));
        var header = JsonSerializer.Deserialize<JsonElement>(D(parts[0]));
        var payload = JsonSerializer.Deserialize<JsonElement>(D(parts[1]));
        Assert.Equal(("ES256", "KEY1234567"), (header.GetProperty("alg").GetString(), header.GetProperty("kid").GetString()));
        Assert.Equal(("TEAM123456", "ca.exemple.web", "https://appleid.apple.com"), (payload.GetProperty("iss").GetString(), payload.GetProperty("sub").GetString(), payload.GetProperty("aud").GetString()));
        Assert.InRange(payload.GetProperty("exp").GetInt64() - now.ToUnixTimeSeconds(), 1, 600);
        // The key as pasted in a variable, on one line with "\n", or without its BEGIN/END lines: same result.
        var oneLine = new ExternalAuthOptions.AppleAuth { ServicesId = apple.ServicesId, TeamId = apple.TeamId, KeyId = apple.KeyId, PrivateKey = apple.PrivateKey.ReplaceLineEndings("\\n") };
        var bare = new ExternalAuthOptions.AppleAuth { ServicesId = apple.ServicesId, TeamId = apple.TeamId, KeyId = apple.KeyId, PrivateKey = Convert.ToBase64String(key.ExportPkcs8PrivateKey()) };
        foreach (var variant in new[] { oneLine, bare })
        {
            var p = ExternalIdentity.AppleClientSecret(variant, now).Split('.');
            Assert.True(key.VerifyData(Encoding.ASCII.GetBytes($"{p[0]}.{p[1]}"), D(p[2]), HashAlgorithmName.SHA256));
        }
    }
}
