using System.Globalization;
using System.Text;

namespace IamNutrition.Api.Data;

/// <summary>Normalizes text for accent-insensitive search ("Bœuf haché" → "boeuf hache").</summary>
public static class TextNormalizer
{
    public static string Normalize(string? input)
    {
        if (string.IsNullOrWhiteSpace(input)) return "";
        var s = input.Trim().ToLowerInvariant()
            .Replace("œ", "oe").Replace("æ", "ae").Replace(' ', ' ');
        var decomposed = s.Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(decomposed.Length);
        foreach (var c in decomposed)
            if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark) sb.Append(c);
        // Collapse multiple spaces.
        return string.Join(' ', sb.ToString().Normalize(NormalizationForm.FormC)
            .Split(' ', StringSplitOptions.RemoveEmptyEntries));
    }
}
