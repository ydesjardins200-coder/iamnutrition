using System.Security.Cryptography;
using System.Text;

namespace IamNutrition.Api.Auth;

/// <summary>
/// Who a request comes from, for rate limits. Behind the site (Netlify relays /api), every request comes from the
/// relay's IP: the site's middleware then adds the visitor IP with a shared secret (RateLimits:ProxySecret =
/// IAM_PROXY_SECRET on Netlify). Without the secret, the connection IP is used.
/// </summary>
public static class ClientKey
{
    public const string SecretHeader = "X-Iam-Proxy-Secret";
    public const string IpHeader = "X-Iam-Client-Ip";

    public static string Of(HttpContext ctx, IConfiguration config) =>
        FromProxy(ctx, config) is { } ip ? $"v:{ip}" : $"c:{ctx.Connection.RemoteIpAddress?.ToString() ?? "anon"}";

    public static string Via(HttpContext ctx, IConfiguration config) => FromProxy(ctx, config) is null ? "direct" : "proxy";

    private static string? FromProxy(HttpContext ctx, IConfiguration config)
    {
        var secret = config["RateLimits:ProxySecret"];
        if (string.IsNullOrEmpty(secret)) return null;
        var given = ctx.Request.Headers[SecretHeader].ToString();
        if (given.Length == 0 || !CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(given), Encoding.UTF8.GetBytes(secret))) return null;
        var ip = ctx.Request.Headers[IpHeader].ToString().Split(',')[0].Trim();
        return ip.Length is > 0 and <= 64 ? ip : null;
    }
}
