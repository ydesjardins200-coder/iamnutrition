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

    public static string FromUrl(string url)
    {
        var uri = new Uri(url);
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
