using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using IamNutrition.Core.Nutrition;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// Admin › Contenu (admin and content roles): the shared food list (values, photo, on/off), searches that found
/// nothing, and the coach tips. Every change is logged.
/// </summary>
public static class ContentEndpoints
{
    public sealed record FoodRow(int Id, string Name, FoodGroup Group, FoodUnit Unit, double Portion, double Kcal, double ProteinG, double CarbG, double FatG,
        string Source, string? ImageUrl, bool IsActive, DateTimeOffset? EditedAt);
    public sealed record FoodPage(List<FoodRow> Items, int Total, int Page, int PageSize);
    public sealed record FoodEdit(string Name, FoodGroup Group, FoodUnit Unit, double Portion, double Kcal, double ProteinG, double CarbG, double FatG,
        double? FibreG, double? SodiumMg, double? SatFatG, double? SugarG, int? GlycemicIndex, string? ImageUrl, bool IsActive);
    public sealed record FoodFull(FoodRow Row, double? FibreG, double? SodiumMg, double? SatFatG, double? SugarG, int? GlycemicIndex, int UsedBy);
    public sealed record PhotoOption(string Url, int Foods);
    public sealed record MissRow(string Term, int Count, DateTimeOffset LastAt);
    public sealed record CoachRow(string Key, string Label, string DefaultText, string Text, bool Custom);
    public sealed record CoachEdit(string? Text);

    public static void MapContent(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/admin/content").WithTags("Admin").RequireAuthorization(Policies.Content);

        g.MapGet("/foods", async (string? q, string? source, bool? inactive, int? page, AppDbContext db, CancellationToken ct) =>
        {
            var query = db.Foods.AsNoTracking().Where(f => f.OwnerProfileId == null && f.Source != "recipe" && f.Source != "off");
            if (source is { Length: > 0 }) query = query.Where(f => f.Source == source);
            if (inactive == true) query = query.Where(f => !f.IsActive);
            if (TextNormalizer.Normalize(q) is { Length: > 0 } norm)
                foreach (var w in norm.Split(' ', StringSplitOptions.RemoveEmptyEntries)) query = query.Where(f => f.NormalizedName.Contains(w));
            var total = await query.CountAsync(ct);
            const int size = 50;
            var p = Math.Max(1, page ?? 1);
            var list = await query.OrderBy(f => f.Name).Skip((p - 1) * size).Take(size).Select(f => Row(f)).ToListAsync(ct);
            return Results.Ok(new FoodPage(list, total, p, size));
        });

        g.MapGet("/foods/{id:int}", async (int id, AppDbContext db, CancellationToken ct) =>
        {
            var f = await db.Foods.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id && x.OwnerProfileId == null, ct);
            if (f is null) return Results.NotFound();
            var used = await db.FoodLog.Where(e => e.FoodId == id).Select(e => e.ProfileId).Distinct().CountAsync(ct);
            return Results.Ok(new FoodFull(Row(f), f.FibreG, f.SodiumMg, f.SatFatG, f.SugarG, f.GlycemicIndex, used));
        });

        // Photos already in the library (one per visual subject), to give a food the right one.
        g.MapGet("/photos", async (string? q, AppDbContext db, CancellationToken ct) =>
        {
            var norm = TextNormalizer.Normalize(q).Replace(' ', '-');
            var list = await db.Foods.AsNoTracking().Where(f => f.ImageUrl != null && f.ImageUrl.StartsWith(FoodImageSeeder.Prefix))
                .GroupBy(f => f.ImageUrl!).Select(x => new PhotoOption(x.Key, x.Count())).ToListAsync(ct);
            return Results.Ok(list.Where(x => norm.Length == 0 || x.Url.Contains(norm)).OrderByDescending(x => x.Foods).Take(60));
        });

        g.MapPut("/foods/{id:int}", async (int id, FoodEdit r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            if (Invalid(r) is { } err) return Results.Problem(err, statusCode: 400);
            var f = await db.Foods.FirstOrDefaultAsync(x => x.Id == id && x.OwnerProfileId == null && x.Source != "recipe");
            if (f is null) return Results.NotFound();
            var changed = new List<string>();
            void Set<T>(string label, T before, T after, Action<T> apply) { if (!EqualityComparer<T>.Default.Equals(before, after)) { apply(after); changed.Add(label); } }
            Set("nom", f.Name, r.Name.Trim(), v => { f.Name = v; f.NormalizedName = TextNormalizer.Normalize(v); });
            Set("groupe", f.Group, r.Group, v => f.Group = v);
            Set("unité", f.Unit, r.Unit, v => f.Unit = v);
            Set("portion", f.Portion, r.Portion, v => f.Portion = v);
            Set("calories", f.Kcal, r.Kcal, v => f.Kcal = v);
            Set("protéines", f.ProteinG, r.ProteinG, v => f.ProteinG = v);
            Set("glucides", f.CarbG, r.CarbG, v => f.CarbG = v);
            Set("lipides", f.FatG, r.FatG, v => f.FatG = v);
            Set("fibres", f.FibreG, r.FibreG, v => f.FibreG = v);
            Set("sodium", f.SodiumMg, r.SodiumMg, v => f.SodiumMg = v);
            Set("gras saturés", f.SatFatG, r.SatFatG, v => f.SatFatG = v);
            Set("sucres", f.SugarG, r.SugarG, v => f.SugarG = v);
            Set("indice glycémique", f.GlycemicIndex, r.GlycemicIndex, v => f.GlycemicIndex = v);
            Set("photo", f.ImageUrl, string.IsNullOrWhiteSpace(r.ImageUrl) ? null : r.ImageUrl.Trim(), v => f.ImageUrl = v);
            Set(r.IsActive ? "réactivé" : "désactivé", f.IsActive, r.IsActive, v => f.IsActive = v);
            if (changed.Count == 0) return Results.Ok(Row(f));
            f.EditedAt = clock.GetUtcNow();
            await db.SaveChangesAsync();
            await AdminEndpoints.AuditAsync(db, http, "food.edit", f.Name, string.Join(", ", changed));
            return Results.Ok(Row(f));
        });

        // A food the list is missing (often from "Recherches sans résultat").
        g.MapPost("/foods", async (FoodEdit r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            if (Invalid(r) is { } err) return Results.Problem(err, statusCode: 400);
            var name = r.Name.Trim();
            var f = new Food
            {
                Name = name, NormalizedName = TextNormalizer.Normalize(name), Group = r.Group, Unit = r.Unit, Portion = r.Portion,
                Kcal = r.Kcal, ProteinG = r.ProteinG, CarbG = r.CarbG, FatG = r.FatG, FibreG = r.FibreG, SodiumMg = r.SodiumMg, SatFatG = r.SatFatG,
                SugarG = r.SugarG, GlycemicIndex = r.GlycemicIndex, ImageUrl = string.IsNullOrWhiteSpace(r.ImageUrl) ? null : r.ImageUrl.Trim(),
                IsActive = r.IsActive, Source = "iam", EditedAt = clock.GetUtcNow(),
            };
            db.Foods.Add(f);
            await db.SaveChangesAsync();
            await db.FoodSearchMisses.Where(m => f.NormalizedName.Contains(m.Term)).ExecuteDeleteAsync();
            await AdminEndpoints.AuditAsync(db, http, "food.create", f.Name);
            return Results.Created($"/api/admin/content/foods/{f.Id}", Row(f));
        });

        // Only a food nobody uses. Otherwise: deactivate it (it leaves the search, the journals keep their values).
        g.MapDelete("/foods/{id:int}", async (int id, HttpContext http, AppDbContext db) =>
        {
            var f = await db.Foods.FirstOrDefaultAsync(x => x.Id == id && x.OwnerProfileId == null && x.Source != "recipe");
            return f is null ? Results.NotFound() : await DeleteSharedAsync(db, http, f, "food.delete", "Cet aliment", "Désactive-le plutôt : il sortira de la recherche.");
        });

        g.MapGet("/search-misses", async (AppDbContext db, CancellationToken ct) =>
            Results.Ok(await db.FoodSearchMisses.AsNoTracking().OrderByDescending(m => m.Count).ThenByDescending(m => m.LastAt).Take(60)
                .Select(m => new MissRow(m.Term, m.Count, m.LastAt)).ToListAsync(ct)));

        g.MapDelete("/search-misses/{term}", async (string term, AppDbContext db) =>
        {
            await db.FoodSearchMisses.Where(m => m.Term == term).ExecuteDeleteAsync();
            return Results.NoContent();
        });

        // ---------- Coach tips ----------
        g.MapGet("/coach", async (AppDbContext db, CancellationToken ct) =>
        {
            var custom = await db.CoachMessages.AsNoTracking().ToDictionaryAsync(x => x.Key, x => x.Text, ct);
            return Results.Ok(RecapEndpoints.TipKeys.Select(k => new CoachRow(k.Key, k.Label, k.Text, custom.GetValueOrDefault(k.Key) ?? k.Text, custom.ContainsKey(k.Key))));
        });

        g.MapPut("/coach/{key}", async (string key, CoachEdit r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var def = RecapEndpoints.TipKeys.FirstOrDefault(k => k.Key == key);
            if (def.Key is null) return Results.NotFound();
            var text = (r.Text ?? "").Trim();
            if (text.Length > 300) return Results.Problem("300 caractères au plus.", statusCode: 400);
            var row = await db.CoachMessages.FirstOrDefaultAsync(x => x.Key == key);
            if (text.Length == 0 || text == def.Text) { if (row is not null) db.CoachMessages.Remove(row); }
            else if (row is null) db.CoachMessages.Add(new CoachMessage { Key = key, Text = text, UpdatedAt = clock.GetUtcNow() });
            else { row.Text = text; row.UpdatedAt = clock.GetUtcNow(); }
            await db.SaveChangesAsync();
            await AdminEndpoints.AuditAsync(db, http, "coach.edit", def.Label);
            return Results.NoContent();
        });
    }

    private static FoodRow Row(Food f) => new(f.Id, f.Name, f.Group, f.Unit, f.Portion, f.Kcal, f.ProteinG, f.CarbG, f.FatG, f.Source, f.ImageUrl, f.IsActive, f.EditedAt);

    /// <summary>
    /// Deletes a shared food or recipe only when nothing points to it: no journal entry, no recipe using it as an
    /// ingredient, no plan (members' plans and plan types), no favourite, no fridge item. Otherwise 409 with the counts.
    /// </summary>
    internal static async Task<IResult> DeleteSharedAsync(AppDbContext db, HttpContext http, Food f, string action, string what, string instead)
    {
        var uses = new (int N, string One, string Many)[]
        {
            (await db.FoodLog.CountAsync(x => x.FoodId == f.Id), "entrée de journal", "entrées de journal"),
            (await db.Set<RecipeIngredient>().CountAsync(x => x.FoodId == f.Id), "recette", "recettes"),
            (await db.MealPlanItems.CountAsync(x => x.FoodId == f.Id), "ligne de plan", "lignes de plan"),
            (await db.Set<FavoriteFood>().CountAsync(x => x.FoodId == f.Id), "favori", "favoris"),
            (await db.Set<FridgeItem>().CountAsync(x => x.FoodId == f.Id), "aliment de frigo", "aliments de frigo"),
        }.Where(u => u.N > 0).Select(u => $"{u.N} {(u.N > 1 ? u.Many : u.One)}").ToList();
        if (uses.Count > 0) return Results.Problem($"{what} est utilisé ({string.Join(", ", uses)}) : on ne peut pas le supprimer. {instead}", statusCode: 409);
        db.Foods.Remove(f);
        await db.SaveChangesAsync();
        await AdminEndpoints.AuditAsync(db, http, action, f.Name);
        return Results.NoContent();
    }

    private static string? Invalid(FoodEdit r)
    {
        if (string.IsNullOrWhiteSpace(r.Name) || r.Name.Trim().Length is < 2 or > 200) return "Nom invalide (2 à 200 caractères).";
        if (!Enum.IsDefined(r.Group) || !Enum.IsDefined(r.Unit)) return "Groupe ou unité invalide.";
        if (r.Portion is <= 0 or > 5000) return "Portion invalide.";
        if (new[] { r.Kcal, r.ProteinG, r.CarbG, r.FatG }.Any(v => v is < 0 or > 5000)) return "Valeurs nutritives invalides.";
        if (new[] { r.FibreG, r.SodiumMg, r.SatFatG, r.SugarG }.Any(v => v is < 0 or > 50000)) return "Valeurs nutritives invalides.";
        if (r.GlycemicIndex is < 0 or > 150) return "Indice glycémique invalide.";
        if (r.ImageUrl is { Length: > 0 } u && !(u.StartsWith(FoodImageSeeder.Prefix) || u.StartsWith(ImageEndpoints.Prefix))) return "Photo : choisis une photo de la bibliothèque ou téléverse-la.";
        return null;
    }
}
