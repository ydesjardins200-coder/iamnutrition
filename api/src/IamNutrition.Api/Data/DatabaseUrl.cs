using Npgsql;

namespace IamNutrition.Api.Data;

public static class DatabaseUrl
{
    /// <summary>
    /// Resolves the connection string: ConnectionStrings:Default, otherwise DATABASE_URL
    /// (format postgres://user:pass@host:port/db, provided by Railway).
    /// </summary>
    public static string? Resolve(IConfiguration config)
    {
        var cs = config.GetConnectionString("Default");
        if (!string.IsNullOrWhiteSpace(cs)) return cs;
        var url = config["DATABASE_URL"];
        return string.IsNullOrWhiteSpace(url) ? null : FromUrl(url);
    }

    /// <summary>
    /// Accepts postgres://… or postgresql://… (Railway), or an Npgsql connection string (Host=…).
    /// Tolerates surrounding spaces and quotes. Never puts the value in the error (it contains the password).
    /// </summary>
    public static string FromUrl(string raw)
    {
        var url = raw.Trim().Trim('"', '\'').Trim();
        if (url.Contains("Host=", StringComparison.OrdinalIgnoreCase) && !url.Contains("://"))
            return new NpgsqlConnectionStringBuilder(url).ConnectionString;
        if (url.StartsWith("${{", StringComparison.Ordinal))
            throw new InvalidOperationException(
                "DATABASE_URL contient une référence Railway non résolue (${{...}}). Vérifie que le nom du service Postgres dans la référence correspond exactement à celui du projet.");
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) || uri.Scheme is not ("postgres" or "postgresql") || string.IsNullOrEmpty(uri.Host))
            throw new InvalidOperationException(
                "DATABASE_URL n'est pas une URL Postgres valide (attendu : postgresql://utilisateur:motdepasse@hôte:port/base).");
        var userInfo = uri.UserInfo.Split(':', 2);
        var b = new NpgsqlConnectionStringBuilder
        {
            Host = uri.Host,
            Port = uri.Port > 0 ? uri.Port : 5432,
            Database = uri.AbsolutePath.TrimStart('/'),
            Username = Uri.UnescapeDataString(userInfo[0]),
            Password = userInfo.Length > 1 ? Uri.UnescapeDataString(userInfo[1]) : null,
        };
        // Railway private network (*.railway.internal): no TLS. Public proxy: TLS required.
        b.SslMode = uri.Host.EndsWith(".railway.internal", StringComparison.OrdinalIgnoreCase) ? SslMode.Disable : SslMode.Require;
        return b.ConnectionString;
    }
}
