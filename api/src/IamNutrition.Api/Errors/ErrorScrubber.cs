using System.Text.RegularExpressions;

namespace IamNutrition.Api.Errors;

/// <summary>
/// Turns what a browser or an exception says into something that can be kept without personal data (Law 25).
/// The rule: keep what describes the code, drop what may be content. Numbers, quoted text, addresses, emails and
/// identifiers in a path all go; the name of a property the code tried to read stays.
/// </summary>
public static partial class ErrorScrubber
{
    public const int MaxMessage = 240, MaxPath = 160, MaxFrames = 6;

    /// <summary>One line, without emails, web addresses, quoted text nor numbers.</summary>
    public static string Message(string? raw)
    {
        var s = (raw ?? "").Trim();
        if (s.Length > 2000) s = s[..2000];
        s = s.Split('\n', 2)[0].Trim();
        s = Url().Replace(s, "[adresse]");
        s = Email().Replace(s, "[courriel]");
        s = Quoted().Replace(s, m =>
            // "reading 'meals'", "evaluating 'd.meals.length'", "property \"meals\"": a name from our own code.
            m.Groups["code"].Success && CodeName().IsMatch(m.Groups["text"].Value)
                ? m.Value
                : m.Groups["code"].Value + "'…'");
        s = Number().Replace(s, "#"); // but "Minified React error #418" keeps its number: it is the error
        s = Control().Replace(s, " ").Trim();
        return s.Length > MaxMessage ? s[..MaxMessage] : s;
    }

    /// <summary>Type of the error: an identifier, or "Error".</summary>
    public static string Kind(string? raw) => raw is not null && KindName().IsMatch(raw) ? raw : "Error";

    /// <summary>The page, without its parameters: every segment that is not a plain word of our routes becomes ":id".</summary>
    public static string Path(string? raw)
    {
        var s = (raw ?? "").Split('?', '#')[0];
        var parts = s.Split('/', StringSplitOptions.RemoveEmptyEntries).Take(8)
            .Select(p => p.StartsWith(':') || RouteWord().IsMatch(p) ? p : ":id");
        s = "/" + string.Join('/', parts);
        return s.Length > MaxPath ? s[..MaxPath] : s;
    }

    /// <summary>Places in our own scripts, from a browser's stack: file, line and column. Everything else is dropped.</summary>
    public static List<string> Frames(string? stack)
    {
        var s = stack ?? "";
        if (s.Length > 6000) s = s[..6000];
        return Script().Matches(s).Take(MaxFrames)
            .Select(m => $"{ScriptName(m.Groups["file"].Value)}:{m.Groups["line"].Value}:{m.Groups["col"].Value}").ToList();
    }

    /// <summary>"app/app/page-1a2b3c4d5e6f.js" → "app/app/page.js": the same file from one version to the next.</summary>
    private static string ScriptName(string file)
    {
        file = Uri.UnescapeDataString(file);
        file = Hash().Replace(file.StartsWith("chunks/", StringComparison.Ordinal) ? file[7..] : file, "");
        return file.Length > 100 ? file[^100..] : file;
    }

    /// <summary>A commit, as short as git shows it; null when it is anything else.</summary>
    public static string? Version(string? raw) => raw is not null && Commit().Match(raw) is { Success: true } m ? m.Value : null;

    /// <summary>"Safari · iPhone": the family of the browser and the kind of device, never the full signature.</summary>
    public static string Browser(string? ua)
    {
        if (string.IsNullOrWhiteSpace(ua)) return "inconnu";
        bool Has(string x) => ua.Contains(x, StringComparison.OrdinalIgnoreCase);
        var name = Has("Edg") ? "Edge" : Has("SamsungBrowser") ? "Samsung" : Has("FxiOS") || Has("Firefox") ? "Firefox"
            : Has("CriOS") || Has("Chrome") ? "Chrome" : Has("Safari") ? "Safari" : "autre";
        var device = Has("iPhone") ? "iPhone" : Has("iPad") ? "iPad" : Has("Android") ? "Android"
            : Has("Windows") ? "Windows" : Has("Macintosh") ? "Mac" : Has("Linux") ? "Linux" : "autre";
        return $"{name} · {device}";
    }

    [GeneratedRegex(@"\b(?:https?|blob|data|file):[^\s""'<>)]+", RegexOptions.IgnoreCase)] private static partial Regex Url();
    [GeneratedRegex(@"[^\s@""'<>(]+@[^\s@""'<>)]+")] private static partial Regex Email();
    // The opening ' must not follow a letter: "can't" is not a quote. A quote left open (text cut by the browser, or an
    // apostrophe inside) takes everything after it.
    [GeneratedRegex(@"(?<code>\b(?:reading|evaluating|property|setting)\s+)?(?:(?<![\p{L}\d])'(?<text>[^']*)'(?!\p{L})|""(?<text>[^""]*)""|`(?<text>[^`]*)`|«(?<text>[^»]*)»|“(?<text>[^”]*)”|(?:(?<![\p{L}\d])'|[""`«“])(?<text>.*)$)")]
    private static partial Regex Quoted();
    [GeneratedRegex(@"^[A-Za-z_$][\w$]*(?:\??\.[A-Za-z_$][\w$]*|\[\w*\]|\(\))*$")] private static partial Regex CodeName();
    [GeneratedRegex(@"(?<!React error #\d*)\d+(?:[.,]\d+)*")] private static partial Regex Number();
    [GeneratedRegex(@"[\p{Cc}\p{Cf}]+")] private static partial Regex Control();
    [GeneratedRegex(@"^[A-Za-z_$][\w$.]{0,59}$")] private static partial Regex KindName();
    [GeneratedRegex(@"^[a-z][a-z\-]{0,30}$")] private static partial Regex RouteWord();
    [GeneratedRegex(@"/_next/static/(?<file>[\w\-./%()\[\]]{1,200}?\.js)(?:\?[^:\s]*)?:(?<line>\d{1,7}):(?<col>\d{1,7})")] private static partial Regex Script();
    [GeneratedRegex(@"-[0-9a-f]{8,}(?=\.js$)")] private static partial Regex Hash();
    [GeneratedRegex(@"^[0-9a-f]{7}(?=[0-9a-f]{0,33}$)")] private static partial Regex Commit();
}
