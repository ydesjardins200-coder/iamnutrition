using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using IamNutrition.Api.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;

namespace IamNutrition.Api.Auth;

/// <summary>
/// Config section "ExternalAuth": signing in with Google or Apple. A provider is on only when everything it needs is
/// set; otherwise its route answers 404 and the site shows no button for it.
/// </summary>
public sealed class ExternalAuthOptions
{
    public GoogleAuth Google { get; set; } = new();
    public AppleAuth Apple { get; set; } = new();

    public sealed class GoogleAuth
    {
        /// <summary>OAuth client ID (public; the site needs the same one, NEXT_PUBLIC_GOOGLE_CLIENT_ID).</summary>
        public string ClientId { get; set; } = "";
        public string ClientSecret { get; set; } = "";
        public bool IsConfigured => ClientId.Length > 0 && ClientSecret.Length > 0;
    }

    public sealed class AppleAuth
    {
        /// <summary>The Services ID (public; the site needs the same one, NEXT_PUBLIC_APPLE_SERVICES_ID).</summary>
        public string ServicesId { get; set; } = "";
        public string TeamId { get; set; } = "";
        public string KeyId { get; set; } = "";
        /// <summary>The contents of the .p8 key file (with or without its BEGIN/END lines).</summary>
        public string PrivateKey { get; set; } = "";
        public bool IsConfigured => ServicesId.Length > 0 && TeamId.Length > 0 && KeyId.Length > 0 && PrivateKey.Length > 0;
    }
}

/// <summary>Who the provider says this is. Email is the one the provider vouches for (EmailVerified), or it is not used.</summary>
public sealed record ExternalUser(string Provider, string Subject, string Email, bool EmailVerified);

/// <summary>
/// Turns the one-time code the provider's sign-in window gave the browser into an identity, by asking the provider
/// directly (server to server). Behind an interface so the account rules are tested without calling Google or Apple.
/// </summary>
public interface IExternalIdentity
{
    bool Has(string provider);
    /// <summary>Null when the code is refused or the answer is not a valid identity for our app.</summary>
    Task<ExternalUser?> RedeemAsync(string provider, string code, CancellationToken ct = default);
}

public sealed class ExternalIdentity(HttpClient http, IOptions<ExternalAuthOptions> options, IConfiguration config, TimeProvider clock, ILogger<ExternalIdentity> log) : IExternalIdentity
{
    public const string Google = "google", Apple = "apple";

    public bool Has(string provider) => provider switch
    {
        Google => options.Value.Google.IsConfigured,
        Apple => options.Value.Apple.IsConfigured,
        _ => false,
    };

    public async Task<ExternalUser?> RedeemAsync(string provider, string code, CancellationToken ct = default)
    {
        if (!Has(provider)) return null;
        var o = options.Value;
        var webUrl = (config["App:WebUrl"] ?? "http://localhost:3000").TrimEnd('/');
        var (url, form, audience, issuers) = provider == Google
            ? ("https://oauth2.googleapis.com/token",
               new Dictionary<string, string> { ["code"] = code, ["client_id"] = o.Google.ClientId, ["client_secret"] = o.Google.ClientSecret, ["redirect_uri"] = "postmessage", ["grant_type"] = "authorization_code" },
               o.Google.ClientId, new[] { "https://accounts.google.com", "accounts.google.com" })
            : ("https://appleid.apple.com/auth/token",
               new Dictionary<string, string> { ["code"] = code, ["client_id"] = o.Apple.ServicesId, ["client_secret"] = AppleClientSecret(o.Apple, clock.GetUtcNow()), ["redirect_uri"] = $"{webUrl}/connexion", ["grant_type"] = "authorization_code" },
               o.Apple.ServicesId, new[] { "https://appleid.apple.com" });
        try
        {
            using var res = await http.PostAsync(url, new FormUrlEncodedContent(form), ct);
            if (!res.IsSuccessStatusCode)
            {
                log.LogWarning("Connexion {Provider} refusée par le fournisseur : HTTP {Status}", provider, (int)res.StatusCode);
                return null;
            }
            var body = await res.Content.ReadFromJsonAsync<JsonElement>(ct);
            // The token comes straight from the provider over TLS, in answer to our own secret: its content is the
            // provider's word. We still check it was made for our app, by that provider, and has not expired.
            return body.TryGetProperty("id_token", out var t) && t.GetString() is { } idToken ? ReadIdToken(provider, idToken, audience, issuers, clock.GetUtcNow()) : null;
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or JsonException or CryptographicException)
        {
            log.LogWarning("Connexion {Provider} : échec ({Error})", provider, e.GetType().Name);
            return null;
        }
    }

    /// <summary>Reads the identity in an ID token and checks who it is for (aud), who made it (iss) and that it is still valid.</summary>
    public static ExternalUser? ReadIdToken(string provider, string idToken, string audience, string[] issuers, DateTimeOffset now)
    {
        var parts = idToken.Split('.');
        if (parts.Length != 3) return null;
        JsonElement p;
        try { p = JsonSerializer.Deserialize<JsonElement>(FromBase64Url(parts[1])); }
        catch (Exception e) when (e is JsonException or FormatException) { return null; }
        if (p.ValueKind != JsonValueKind.Object) return null;
        string? S(string name) => p.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
        // "aud" is a string for both providers; "exp" is a number of seconds.
        if (S("aud") != audience || S("iss") is not { } iss || !issuers.Contains(iss)) return null;
        if (!p.TryGetProperty("exp", out var exp) || exp.ValueKind != JsonValueKind.Number || DateTimeOffset.FromUnixTimeSeconds(exp.GetInt64()) <= now) return null;
        if (S("sub") is not { Length: > 0 and <= 255 } sub || S("email") is not { Length: > 3 and <= 254 } email) return null;
        // Google sends a boolean, Apple a boolean or the text "true".
        var verified = p.TryGetProperty("email_verified", out var ev) && (ev.ValueKind == JsonValueKind.True || (ev.ValueKind == JsonValueKind.String && ev.GetString() == "true"));
        return new ExternalUser(provider, sub, email.Trim(), verified);
    }

    /// <summary>Apple's "client secret": a short-lived token we sign ourselves with the key of the developer account (ES256).</summary>
    public static string AppleClientSecret(ExternalAuthOptions.AppleAuth a, DateTimeOffset now)
    {
        static string B64(byte[] b) => Convert.ToBase64String(b).TrimEnd('=').Replace('+', '-').Replace('/', '_');
        var header = B64(JsonSerializer.SerializeToUtf8Bytes(new { alg = "ES256", kid = a.KeyId }));
        var payload = B64(JsonSerializer.SerializeToUtf8Bytes(new { iss = a.TeamId, iat = now.ToUnixTimeSeconds(), exp = now.AddMinutes(5).ToUnixTimeSeconds(), aud = "https://appleid.apple.com", sub = a.ServicesId }));
        using var key = ECDsa.Create();
        var pem = a.PrivateKey.Replace("\\n", "\n").Trim();
        if (pem.Contains("BEGIN", StringComparison.Ordinal)) key.ImportFromPem(pem);
        else key.ImportPkcs8PrivateKey(Convert.FromBase64String(pem.ReplaceLineEndings("")), out _);
        var signature = key.SignData(Encoding.ASCII.GetBytes($"{header}.{payload}"), HashAlgorithmName.SHA256); // r‖s, as JWT wants it
        return $"{header}.{payload}.{B64(signature)}";
    }

    private static byte[] FromBase64Url(string s)
    {
        s = s.Replace('-', '+').Replace('_', '/');
        return Convert.FromBase64String(s.PadRight(s.Length + (4 - s.Length % 4) % 4, '='));
    }
}

public static class ExternalSignInEndpoints
{
    public sealed record ExternalRequest(string? Provider, string? Code);
    /// <summary>Created: a new account was made (the site then leads to the first profile).</summary>
    public sealed record ExternalResult(bool Created);

    public static void MapExternalSignIn(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/auth/external").WithTags("Auth").AllowAnonymous().RequireRateLimiting("auth");

        // Which buttons the API can honour (the site also needs each provider's public id at build).
        g.MapGet("/", (IExternalIdentity ext) => Results.Ok(new { google = ext.Has(ExternalIdentity.Google), apple = ext.Has(ExternalIdentity.Apple) }));

        g.MapPost("/", async (ExternalRequest req, IExternalIdentity ext, UserManager<AppUser> users, SignInManager<AppUser> signIn, CancellationToken ct) =>
        {
            var provider = req.Provider?.Trim().ToLowerInvariant() ?? "";
            if (!ext.Has(provider)) return Results.NotFound();
            if (req.Code is not { Length: > 0 and <= 4096 } code) return Results.Problem("Connexion incomplète.", statusCode: 400);
            var who = await ext.RedeemAsync(provider, code, ct);
            // An address the provider does not vouch for could be someone else's: it opens nothing.
            if (who is null || !who.EmailVerified) return Results.Problem("La connexion n'a pas pu être confirmée. Réessaie, ou utilise ton courriel et ton mot de passe.", statusCode: 401);

            var created = false;
            var user = await users.FindByLoginAsync(who.Provider, who.Subject);
            if (user is null)
            {
                user = await users.FindByEmailAsync(who.Email);
                if (user is null)
                {
                    user = new AppUser { UserName = who.Email, Email = who.Email, EmailConfirmed = true };
                    var made = await users.CreateAsync(user); // no password: this account signs in with the provider (or sets one with "Mot de passe oublié")
                    if (!made.Succeeded) return Results.Problem("Le compte n'a pas pu être créé.", statusCode: 400);
                    created = true;
                }
                else if (!user.EmailConfirmed)
                {
                    // An account already uses this address but never proved it owns it: whoever made it may not be this
                    // person. The provider's word settles it: the address is theirs, and the old password no longer opens it.
                    await users.RemovePasswordAsync(user);
                    user.EmailConfirmed = true;
                    await users.UpdateAsync(user);
                    await users.UpdateSecurityStampAsync(user);
                }
                var linked = await users.AddLoginAsync(user, new UserLoginInfo(who.Provider, who.Subject, who.Provider));
                if (!linked.Succeeded) return Results.Problem("La connexion n'a pas pu être enregistrée.", statusCode: 400);
            }
            if (await users.IsLockedOutAsync(user)) return Results.Problem("Ce compte est verrouillé pour le moment.", statusCode: 423);
            await signIn.SignInAsync(user, isPersistent: true);
            return Results.Ok(new ExternalResult(created));
        });
    }
}
