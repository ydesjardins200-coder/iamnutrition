using IamNutrition.Api.Auth;
using IamNutrition.Api.Billing;
using IamNutrition.Api.Data;
using IamNutrition.Api.Prompts;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace IamNutrition.Api.Endpoints;

/// <summary>Invitations to Premium in the app (B-26): which one to show today, what the member did with it, and the admin's switch.</summary>
public static class PromptEndpoints
{
    public sealed record Invitation(string Key, string Text, string Wanted, string Back);
    /// <summary>On: the member accepts them. Enabled: the team turned them on.</summary>
    public sealed record Preference(bool On, bool Enabled);
    public sealed record PreferenceEdit(bool On);
    public sealed record SettingsEdit(bool Enabled, int GapDays, int PauseDays);
    /// <summary>People, not views. Premium: those who paid for it on the day they followed the invitation, or later.</summary>
    public sealed record Result(string Key, string Text, bool Asked, int Shown, int Clicked, int Dismissed, int Premium);
    public sealed record AdminView(bool Enabled, int GapDays, int PauseDays, int OptedOut, List<Result> Results);

    public static void MapPrompts(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/prompts").WithTags("Prompts").RequireAuthorization();

        // Asked by the Today page, once per visit. 204 on most days.
        g.MapGet("/next", async (DateOnly? today, HttpContext http, AppDbContext db, FeatureStore features, TimeProvider clock, MealPhoto.IMealPhotoAnalyzer photo,
            MealPhoto.INutritionLabelReader label, MealPhoto.IMealTextParser sentence, MealPhoto.IRecipeIdeas ideas, CancellationToken ct) =>
        {
            var settings = await SettingsAsync(db, ct);
            if (!settings.Enabled) return Results.NoContent();
            var id = http.User.UserId();
            if (!await db.Users.AnyAsync(u => u.Id == id && u.PremiumPrompts, ct)) return Results.NoContent();
            var status = await db.Subscriptions.AsNoTracking().Where(s => s.UserId == id).Select(s => s.Status).FirstOrDefaultAsync(ct);
            // A renewal waiting for a card: that is the message this member needs, not another offer.
            if (Subscription.IsUnpaid(status ?? "") || await PremiumHandler.IsPremiumAsync(http.User, db, clock)) return Results.NoContent();
            var profile = await db.Profiles.Where(p => p.UserId == id).Select(p => (Guid?)p.Id).FirstOrDefaultAsync(ct);
            if (profile is not { } pid) return Results.NoContent();

            var off = Features.Off(photo.Enabled, label.Enabled, sentence.Enabled, ideas.Enabled);
            var locked = (await features.AllAsync()).Values.Where(f => f.Premium && !off.Contains(f.Code)).Select(f => f.Code).ToHashSet();
            var meals = await db.FoodLog.AsNoTracking().Where(e => e.ProfileId == pid).Select(e => e.Date).Distinct().ToListAsync(ct);
            var moves = await db.WorkoutLog.AsNoTracking().Where(e => e.ProfileId == pid).Select(e => e.Date).Distinct().ToListAsync(ct);
            var member = new PromptMember(false, locked, meals.Count, meals.Count > 0 ? meals.Min() : null, moves.Count, moves.Count > 0 ? moves.Min() : null, meals.Union(moves).Count());
            var seen = await db.PremiumPrompts.AsNoTracking().Where(p => p.UserId == id).Select(p => new PromptSeen(p.Key, p.DaysShown, p.LastShownOn, p.DismissedOn, p.ClickedOn)).ToListAsync(ct);
            return PromptRules.Next(member, seen, false, Today(today, clock), settings) is { } m ? Results.Ok(new Invitation(m.Key, m.Text, m.Wanted, m.Back)) : Results.NoContent();
        });

        g.MapPost("/{key}/{what}", async (string key, string what, DateOnly? today, HttpContext http, AppDbContext db, TimeProvider clock, CancellationToken ct) =>
        {
            if (PromptRules.All.All(m => m.Key != key) || what is not ("view" or "click" or "dismiss")) return Results.NotFound();
            var (id, day) = (http.User.UserId(), Today(today, clock));
            // One statement: two tabs at once make one row, and a day counts once.
            await db.Database.ExecuteSqlAsync($"""
                insert into "PremiumPrompts" ("UserId", "Key", "DaysShown", "LastShownOn", "DismissedOn", "ClickedOn")
                values ({id}, {key}, 1, {day}, {(what == "dismiss" ? day : null)}, {(what == "click" ? day : null)})
                on conflict ("UserId", "Key") do update set
                  "DaysShown" = "PremiumPrompts"."DaysShown" + case when "PremiumPrompts"."LastShownOn" < excluded."LastShownOn" then 1 else 0 end,
                  "LastShownOn" = greatest("PremiumPrompts"."LastShownOn", excluded."LastShownOn"),
                  "DismissedOn" = coalesce(excluded."DismissedOn", "PremiumPrompts"."DismissedOn"),
                  "ClickedOn" = coalesce("PremiumPrompts"."ClickedOn", excluded."ClickedOn")
                """, ct);
            return Results.NoContent();
        });

        g.MapGet("/preference", async (HttpContext http, AppDbContext db, CancellationToken ct) => Results.Ok(await PreferenceAsync(http.User.UserId(), db, ct)));
        g.MapPut("/preference", async (PreferenceEdit r, HttpContext http, AppDbContext db, CancellationToken ct) =>
        {
            var id = http.User.UserId();
            await db.Users.Where(u => u.Id == id).ExecuteUpdateAsync(x => x.SetProperty(u => u.PremiumPrompts, r.On), ct);
            return Results.Ok(await PreferenceAsync(id, db, ct));
        });

        var admin = app.MapGroup("/api/admin/prompts").WithTags("Admin").RequireAuthorization(Policies.Admin);
        admin.MapGet("/", async (AppDbContext db, IOptions<StripeOptions> stripe, CancellationToken ct) => Results.Ok(await ViewAsync(db, stripe.Value.IsLive, ct)));
        admin.MapPut("/", async (SettingsEdit r, HttpContext http, AppDbContext db, IOptions<StripeOptions> stripe, TimeProvider clock, CancellationToken ct) =>
        {
            if (r.GapDays is < 1 or > 60) return Results.Problem("Entre deux invitations : de 1 à 60 jours.", statusCode: 400);
            if (r.PauseDays is < 7 or > 365) return Results.Problem("Pause après deux refus : de 7 à 365 jours.", statusCode: 400);
            var row = await db.PromptSettings.FirstOrDefaultAsync(ct);
            if (row is null) db.PromptSettings.Add(row = new PromptSettingsRow());
            (row.Enabled, row.GapDays, row.PauseDays, row.UpdatedAt) = (r.Enabled, r.GapDays, r.PauseDays, clock.GetUtcNow());
            await db.SaveChangesAsync(ct);
            await AdminEndpoints.AuditAsync(db, http, "prompts.settings", "Invitations à Premium", $"{(r.Enabled ? "allumées" : "éteintes")} · {r.GapDays} jours entre deux · pause de {r.PauseDays} jours");
            return Results.Ok(await ViewAsync(db, stripe.Value.IsLive, ct));
        });
    }

    /// <summary>The member's own day, as long as it is a day somewhere on Earth now.</summary>
    internal static DateOnly Today(DateOnly? sent, TimeProvider clock)
    {
        var here = RecapEndpoints.FirstDay(clock.GetUtcNow());
        return sent is { } d && Math.Abs(d.DayNumber - here.DayNumber) <= 1 ? d : here;
    }

    private static async Task<PromptSettings> SettingsAsync(AppDbContext db, CancellationToken ct) =>
        await db.PromptSettings.AsNoTracking().FirstOrDefaultAsync(ct) is { } r ? new PromptSettings { Enabled = r.Enabled, GapDays = r.GapDays, PauseDays = r.PauseDays } : new PromptSettings();

    private static async Task<Preference> PreferenceAsync(Guid id, AppDbContext db, CancellationToken ct) =>
        new(await db.Users.Where(u => u.Id == id).Select(u => u.PremiumPrompts).FirstOrDefaultAsync(ct), (await SettingsAsync(db, ct)).Enabled);

    private static async Task<AdminView> ViewAsync(AppDbContext db, bool live, CancellationToken ct)
    {
        var s = await SettingsAsync(db, ct);
        var members = db.Users.Where(u => !u.IsTester && !db.UserRoles.Any(r => r.UserId == u.Id));
        var rows = await db.PremiumPrompts.AsNoTracking().Where(p => members.Any(u => u.Id == p.UserId)).ToListAsync(ct);
        var clickers = rows.Where(r => r.ClickedOn != null).Select(r => r.UserId).Distinct().ToList();
        var bought = (await db.CommerceEvents.AsNoTracking().Where(e => e.Live == live && e.Name == CommerceEvent.PremiumPurchase && e.UserId != null && clickers.Contains(e.UserId.Value))
            .Select(e => new { UserId = e.UserId!.Value, e.At }).ToListAsync(ct)).ToLookup(e => e.UserId, e => RecapEndpoints.FirstDay(e.At));
        return new(s.Enabled, s.GapDays, s.PauseDays, await members.CountAsync(u => !u.PremiumPrompts, ct), PromptRules.All.Select(m =>
        {
            var mine = rows.Where(r => r.Key == m.Key).ToList();
            return new Result(m.Key, m.Text, m.Asked, mine.Count, mine.Count(r => r.ClickedOn != null), mine.Count(r => r.DismissedOn != null), mine.Count(r => r.ClickedOn is { } d && bought[r.UserId].Any(b => b >= d)));
        }).ToList());
    }
}
