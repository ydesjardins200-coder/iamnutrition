using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using IamNutrition.Core.Nutrition;
using Microsoft.EntityFrameworkCore;
using static IamNutrition.Api.Endpoints.MealPlanEndpoints;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// Plan templates ("plans types"): ready-made plans written by Dom (admin), shown to Premium members with portions scaled
/// to their macros, and started as a program (copied plan + expected results to compare with the weigh-ins).
/// </summary>
public static class PlanTemplateEndpoints
{
    public sealed record CreateTemplateRequest(string? Name, MealPlanKind Kind, TemplateGoal Goal);
    public sealed record UpdateTemplateRequest(
        string? Name, string? Summary, string? Description, TemplateGoal? Goal, double? KcalAdjustmentPct,
        int? ProteinPct, int? CarbPct, int? FatPct, bool? IsPublished, int? SortOrder);
    public sealed record AdminTemplate(
        Guid Id, string Name, MealPlanKind Kind, TemplateGoal Goal, string Summary, string? Description, double KcalAdjustmentPct,
        int ProteinPct, int CarbPct, int FatPct, bool IsPublished, int SortOrder, int FilledSlots, DateTimeOffset UpdatedAt);

    public sealed record PersonalTargets(
        double MaintenanceKcal, double TargetKcal, double ProteinG, double CarbG, double FatG, bool LowKcalAlert,
        double? WeeklyMinKg, double? WeeklyMaxKg);
    public sealed record TemplateCard(
        Guid Id, string Name, TemplateGoal Goal, string Summary, MealPlanKind Kind, int ProteinPct, int CarbPct, int FatPct, PersonalTargets? Personal, string? ImageUrl = null);
    public sealed record TemplateDetail(TemplateCard Card, string? Description, PlanDto Plan);
    public sealed record StartRequest(ProgramDuration Duration, DateOnly? StartDate);

    public sealed record ProgramDto(
        Guid Id, string TemplateName, TemplateGoal Goal, ProgramDuration Duration, DateOnly StartDate, DateOnly EndDate,
        int Day, int TotalDays, bool Finished, double MaintenanceKcal, double TargetKcal, double StartWeightKg,
        double? LatestWeightKg, double? ChangeKg, double? ExpectedMinKg, double? ExpectedMaxKg, double? EndMinKg, double? EndMaxKg,
        ProgramStatus Status, Guid? MealPlanId, Guid? TemplateId, List<TrackingEndpoints.WeightPoint> Weights);

    /// <summary>Weigh-ins vs expected range. Ahead / Behind = more / less change than expected in the template's direction.</summary>
    public enum ProgramStatus { NoData, OnTrack, Ahead, Behind, Drifting }

    public static void MapPlanTemplates(this IEndpointRouteBuilder app)
    {
        MapAdmin(app.MapGroup("/api/admin/plan-templates").WithTags("Plan templates").RequireAuthorization(Policies.Content));
        // Browsing is open to every member (the showcase sells Premium); grocery, start and copy are Premium.
        MapBrowse(app.MapGroup("/api/plan-templates").WithTags("Plan templates").RequireAuthorization());
        MapMember(app.MapGroup("/api/plan-templates").WithTags("Plan templates").RequireAuthorization(Features.Policy(Features.PlanTemplates)));
        MapPrograms(app.MapGroup("/api/plan-programs").WithTags("Plan templates").RequireAuthorization(Features.Policy(Features.PlanTemplates)));
    }

    // ---------- Admin (Dom): write templates ----------

    private static void MapAdmin(RouteGroupBuilder g)
    {
        g.MapGet("/", async (AppDbContext db) =>
        {
            var list = await db.MealPlanTemplates.AsNoTracking().Include(t => t.Plan).ThenInclude(p => p!.Items)
                .OrderBy(t => t.SortOrder).ThenBy(t => t.Plan!.Name).ToListAsync();
            return Results.Ok(list.Select(ToAdmin));
        });

        g.MapPost("/", async (CreateTemplateRequest r, HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock) =>
        {
            if (string.IsNullOrWhiteSpace(r.Name) || r.Name.Trim().Length > 150) return Results.Problem("Nom invalide.", statusCode: 400);
            if (!Enum.IsDefined(r.Goal) || !Enum.IsDefined(r.Kind)) return Results.Problem("Objectif invalide.", statusCode: 400);
            var d = engine.Settings.TemplateDefaults.GetValueOrDefault(r.Goal) ?? new TemplateDefaults(0, 25, 45, 30);
            var now = clock.GetUtcNow();
            var plan = new MealPlan { ProfileId = null, Name = r.Name.Trim(), Kind = r.Kind, CreatedAt = now, UpdatedAt = now };
            var t = new MealPlanTemplate
            {
                Id = plan.Id, Plan = plan, Goal = r.Goal, KcalAdjustmentPct = d.KcalAdjustmentPct,
                ProteinPct = d.ProteinPct, CarbPct = d.CarbPct, FatPct = d.FatPct,
                SortOrder = await db.MealPlanTemplates.CountAsync(), CreatedByUserId = http.User.UserId(),
            };
            db.MealPlans.Add(plan);
            db.MealPlanTemplates.Add(t);
            await db.SaveChangesAsync();
            return Results.Created($"/api/admin/plan-templates/{t.Id}", ToAdmin(t));
        });

        g.MapGet("/{id:guid}/meta", async (Guid id, AppDbContext db) =>
            await LoadTemplateAsync(db, id) is { } t ? Results.Ok(ToAdmin(t)) : Results.NotFound());

        g.MapPut("/{id:guid}/meta", async (Guid id, UpdateTemplateRequest r, HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock) =>
        {
            var t = await db.MealPlanTemplates.Include(x => x.Plan).ThenInclude(p => p!.Items).FirstOrDefaultAsync(x => x.Id == id);
            if (t is null) return Results.NotFound();
            if (r.Name is { } n)
            {
                if (string.IsNullOrWhiteSpace(n) || n.Trim().Length > 150) return Results.Problem("Nom invalide.", statusCode: 400);
                t.Plan!.Name = n.Trim();
            }
            if (r.Summary is { } s)
            {
                if (s.Trim().Length > 200) return Results.Problem("Résumé trop long (200 caractères).", statusCode: 400);
                t.Summary = s.Trim();
            }
            if (r.Description is { } desc)
            {
                if (desc.Length > 4000) return Results.Problem("Description trop longue.", statusCode: 400);
                t.Description = string.IsNullOrWhiteSpace(desc) ? null : desc.Trim();
            }
            if (r.Goal is { } goal)
            {
                if (!Enum.IsDefined(goal)) return Results.Problem("Objectif invalide.", statusCode: 400);
                t.Goal = goal;
            }
            if (r.KcalAdjustmentPct is { } adj)
            {
                var range = engine.TemplateAdjustmentRange();
                if (adj < range.Min - 1e-9 || adj > range.Max + 1e-9)
                    return Results.Problem($"Ajustement permis : {range.Min:P0} à {range.Max:P0}.", statusCode: 400);
                t.KcalAdjustmentPct = adj;
            }
            if (r.ProteinPct is not null || r.CarbPct is not null || r.FatPct is not null)
            {
                var p = r.ProteinPct ?? t.ProteinPct;
                var c = r.CarbPct ?? t.CarbPct;
                var f = r.FatPct ?? t.FatPct;
                if (NutritionEngine.SplitError(new MacroSplit(p / 100.0, c / 100.0, f / 100.0)) is { } err) return Results.Problem(err, statusCode: 400);
                (t.ProteinPct, t.CarbPct, t.FatPct) = (p, c, f);
            }
            if (r.SortOrder is { } order) t.SortOrder = Math.Clamp(order, 0, 1000);
            if (r.IsPublished is { } pub)
            {
                if (pub)
                {
                    var days = DayCount(t.Plan!);
                    if (Enumerable.Range(0, days).Any(day => !t.Plan!.Items.Any(i => i.DayIndex == day)))
                        return Results.Problem(days == 1 ? "Remplis la journée avant de publier." : "Remplis chaque jour avant de publier.", statusCode: 400);
                    if (string.IsNullOrWhiteSpace(t.Summary)) return Results.Problem("Ajoute un résumé avant de publier.", statusCode: 400);
                }
                if (t.IsPublished != pub) await AdminEndpoints.AuditAsync(db, http, pub ? "template.publish" : "template.unpublish", t.Plan!.Name);
                t.IsPublished = pub;
            }
            t.Plan!.UpdatedAt = clock.GetUtcNow();
            await db.SaveChangesAsync();
            return Results.Ok(ToAdmin(t));
        });

        g.MapDelete("/{id:guid}", async (Guid id, HttpContext http, AppDbContext db) =>
        {
            var name = await db.MealPlans.Where(p => p.Id == id && p.ProfileId == null && p.ProPlanId == null).Select(p => p.Name).FirstOrDefaultAsync();
            if (name is null) return Results.NotFound();
            await db.MealPlans.Where(p => p.Id == id && p.ProfileId == null && p.ProPlanId == null).ExecuteDeleteAsync();
            await AdminEndpoints.AuditAsync(db, http, "template.delete", name);
            return Results.NoContent();
        });

        // Content (read, slots, copy a day, grocery): same routes as a member's plan, owner = none.
        // A pro's own plan has no profile either: it is not the team's to open.
        MapPlanContent(g, async (http, db) => ProPlanEndpoints.RouteId(http) is { } id && await db.MealPlanTemplates.AnyAsync(t => t.Id == id) ? new PlanOwner(null, null) : null, () => Results.NotFound());
    }

    // ---------- Members: browse and start ----------

    private static void MapBrowse(RouteGroupBuilder g)
    {
        g.MapGet("/", async (HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            var list = await db.MealPlanTemplates.AsNoTracking().Include(t => t.Plan).Where(t => t.IsPublished)
                .OrderBy(t => t.SortOrder).ThenBy(t => t.Plan!.Name).ToListAsync();
            return Results.Ok(list.Select(t => ToCard(t, Personal(t, p, engine, clock, out _))));
        });

        g.MapGet("/{id:guid}", async (Guid id, HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock) =>
        {
            var t = await LoadTemplateAsync(db, id, publishedOnly: true);
            if (t is null) return Results.NotFound();
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            var personal = Personal(t, p, engine, clock, out var tt);
            var plan = tt is null ? t.Plan! : Scaled(t.Plan!, tt, engine);
            return Results.Ok(new TemplateDetail(ToCard(t, personal), t.Description, ToDto(plan, null)));
        });

    }

    private static void MapMember(RouteGroupBuilder g)
    {
        g.MapGet("/{id:guid}/grocery", async (Guid id, HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock) =>
        {
            var t = await LoadTemplateAsync(db, id, publishedOnly: true);
            if (t is null) return Results.NotFound();
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            Personal(t, p, engine, clock, out var tt);
            return Results.Ok(Grocery(tt is null ? t.Plan! : Scaled(t.Plan!, tt, engine)));
        });

        // "Partir d'un plan type": a scaled copy in "Mes plans" to adjust freely, without starting a program.
        g.MapPost("/{id:guid}/copy", async (Guid id, HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock) =>
        {
            var t = await LoadTemplateAsync(db, id, publishedOnly: true);
            if (t is null) return Results.NotFound();
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null || Personal(t, p, engine, clock, out var tt) is null || tt is null)
                return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            if (await db.MealPlans.CountAsync(x => x.ProfileId == p.Id) >= MaxPlans)
                return Results.Problem($"Tu as déjà {MaxPlans} plans. Supprimes-en un pour en créer un autre.", statusCode: 400);
            var now = clock.GetUtcNow();
            var scaled = Scaled(t.Plan!, tt, engine);
            var copy = new MealPlan
            {
                ProfileId = p.Id, Name = $"{t.Plan!.Name} (ma version)", Kind = t.Plan!.Kind, CreatedAt = now, UpdatedAt = now,
                TargetKcal = Math.Round(tt.TargetKcal), TargetProteinG = Math.Round(tt.ProteinG), TargetCarbG = Math.Round(tt.CarbG), TargetFatG = Math.Round(tt.FatG),
            };
            copy.Items = scaled.Items.Select(i => new MealPlanItem
            {
                MealPlanId = copy.Id, DayIndex = i.DayIndex, Meal = i.Meal, IsSnack = i.IsSnack, Slot = i.Slot, SlotGroup = i.SlotGroup, FoodId = i.FoodId, Quantity = i.Quantity,
            }).ToList();
            db.MealPlans.Add(copy);
            await db.SaveChangesAsync();
            return Results.Created($"/api/meal-plans/{copy.Id}", new { planId = copy.Id });
        });

        // Start: copy the scaled plan into "Mes plans" and open a program (ends the previous one).
        g.MapPost("/{id:guid}/start", async (Guid id, StartRequest r, HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock) =>
        {
            if (!Enum.IsDefined(r.Duration)) return Results.Problem("Durée invalide.", statusCode: 400);
            var t = await LoadTemplateAsync(db, id, publishedOnly: true);
            if (t is null) return Results.NotFound();
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null || Personal(t, p, engine, clock, out var tt) is null || tt is null)
                return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            if (await db.MealPlans.CountAsync(x => x.ProfileId == p.Id) >= MaxPlans)
                return Results.Problem($"Tu as déjà {MaxPlans} plans. Supprimes-en un pour commencer celui-ci.", statusCode: 400);

            var today = DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
            var start = r.StartDate ?? today;
            if (start < today.AddDays(-1) || start > today.AddDays(14)) return Results.Problem("Date de début invalide.", statusCode: 400);

            var now = clock.GetUtcNow();
            var scaled = Scaled(t.Plan!, tt, engine);
            var single = r.Duration == ProgramDuration.Day || t.Plan!.Kind == MealPlanKind.SingleDay;
            var copy = new MealPlan
            {
                ProfileId = p.Id, Name = t.Plan!.Name, Kind = single ? MealPlanKind.SingleDay : MealPlanKind.Weekly,
                Notes = string.IsNullOrWhiteSpace(t.Summary) ? null : t.Summary, CreatedAt = now, UpdatedAt = now,
                TargetKcal = Math.Round(tt.TargetKcal), TargetProteinG = Math.Round(tt.ProteinG), TargetCarbG = Math.Round(tt.CarbG), TargetFatG = Math.Round(tt.FatG),
            };
            copy.Items = scaled.Items.Where(i => !single || i.DayIndex == 0).Select(i => new MealPlanItem
            {
                MealPlanId = copy.Id, DayIndex = i.DayIndex, Meal = i.Meal, IsSnack = i.IsSnack, Slot = i.Slot, SlotGroup = i.SlotGroup,
                FoodId = i.FoodId, Quantity = i.Quantity,
            }).ToList();

            var days = r.Duration switch { ProgramDuration.Day => 1, ProgramDuration.Week => 7, _ => 28 };
            var proj = engine.Projection(tt.MaintenanceKcal, tt.TargetKcal);
            await db.PlanPrograms.Where(x => x.ProfileId == p.Id && x.EndedAt == null)
                .ExecuteUpdateAsync(s => s.SetProperty(x => x.EndedAt, now));
            var program = new PlanProgram
            {
                ProfileId = p.Id, TemplateId = t.Id, MealPlanId = copy.Id, TemplateName = t.Plan!.Name, Goal = t.Goal, Duration = r.Duration,
                StartDate = start, EndDate = start.AddDays(days - 1), StartWeightKg = p.WeightKg,
                MaintenanceKcal = tt.MaintenanceKcal, TargetKcal = tt.TargetKcal, WeeklyMinKg = proj?.WeeklyMinKg, WeeklyMaxKg = proj?.WeeklyMaxKg,
                CreatedAt = now,
            };
            db.MealPlans.Add(copy);
            db.PlanPrograms.Add(program);
            await db.SaveChangesAsync();
            // The new plan shows up in the journal right away.
            await db.Profiles.Where(x => x.Id == p.Id).ExecuteUpdateAsync(s => s.SetProperty(x => x.FollowedPlanId, copy.Id));
            return Results.Created("/api/plan-programs/current", new { planId = copy.Id, programId = program.Id });
        });
    }

    // ---------- Members: follow the program ----------

    private static void MapPrograms(RouteGroupBuilder g)
    {
        g.MapGet("/current", async (HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.NoContent();
            var program = await db.PlanPrograms.AsNoTracking().FirstOrDefaultAsync(x => x.ProfileId == p.Id && x.EndedAt == null);
            if (program is null) return Results.NoContent();
            var weights = await db.WeightLog.AsNoTracking()
                .Where(x => x.ProfileId == p.Id && x.Date >= program.StartDate && x.Date <= program.EndDate)
                .OrderBy(x => x.Date).Select(x => new TrackingEndpoints.WeightPoint(x.Date, x.WeightKg)).ToListAsync();
            return Results.Ok(ToProgram(program, weights, DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime), engine.Settings));
        });

        g.MapPost("/current/end", async (HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.NotFound();
            var n = await db.PlanPrograms.Where(x => x.ProfileId == p.Id && x.EndedAt == null)
                .ExecuteUpdateAsync(s => s.SetProperty(x => x.EndedAt, clock.GetUtcNow()));
            return n == 0 ? Results.NotFound() : Results.NoContent();
        });
    }

    // ---------- Helpers ----------

    private static Task<MealPlanTemplate?> LoadTemplateAsync(AppDbContext db, Guid id, bool publishedOnly = false) =>
        db.MealPlanTemplates.AsNoTracking().Include(t => t.Plan).ThenInclude(p => p!.Items).ThenInclude(i => i.Food)
            .FirstOrDefaultAsync(t => t.Id == id && (!publishedOnly || t.IsPublished));

    private static MacroSplit Split(MealPlanTemplate t) => new(t.ProteinPct / 100.0, t.CarbPct / 100.0, t.FatPct / 100.0);

    /// <summary>The template's targets for this member (null without a complete profile).</summary>
    private static PersonalTargets? Personal(MealPlanTemplate t, Profile? p, NutritionEngine engine, TimeProvider clock, out TemplateTargets? tt)
    {
        tt = null;
        if (p is null || NutritionEndpoints.TargetsFor(p, engine, clock) is not { } user) return null;
        try { tt = engine.ForTemplate(user, p.Sex, t.KcalAdjustmentPct, Split(t)); }
        catch (ArgumentException) { return null; }
        var proj = engine.Projection(tt.MaintenanceKcal, tt.TargetKcal);
        return new PersonalTargets(
            Math.Round(tt.MaintenanceKcal), Math.Round(tt.TargetKcal), Math.Round(tt.ProteinG), Math.Round(tt.CarbG), Math.Round(tt.FatG),
            tt.LowKcalAlert, proj is null ? null : Math.Round(proj.WeeklyMinKg, 2), proj is null ? null : Math.Round(proj.WeeklyMaxKg, 2));
    }

    /// <summary>Copy of the template content with every day scaled to the member's macros (not saved).</summary>
    internal static MealPlan Scaled(MealPlan plan, TemplateTargets tt, NutritionEngine engine)
    {
        var items = new List<MealPlanItem>();
        foreach (var day in plan.Items.GroupBy(i => i.DayIndex))
        {
            var list = day.OrderBy(i => i.Meal).ThenBy(i => i.IsSnack).ThenBy(i => i.Slot).ToList();
            var q = engine.ScaleDay(list.Select(i => new TemplateSlot(i.SlotGroup, i.Food!.ToNutrients(), i.Food.Unit, i.Quantity)).ToList(), tt.ProteinG, tt.CarbG, tt.FatG);
            items.AddRange(list.Select((i, k) => new MealPlanItem
            {
                Id = i.Id, MealPlanId = plan.Id, DayIndex = i.DayIndex, Meal = i.Meal, IsSnack = i.IsSnack, Slot = i.Slot, SlotGroup = i.SlotGroup,
                FoodId = i.FoodId, Food = i.Food, Quantity = q[k],
            }));
        }
        return new MealPlan { Id = plan.Id, Name = plan.Name, Kind = plan.Kind, Notes = plan.Notes, Items = items, CreatedAt = plan.CreatedAt, UpdatedAt = plan.UpdatedAt };
    }

    private static AdminTemplate ToAdmin(MealPlanTemplate t) => new(
        t.Id, t.Plan!.Name, t.Plan.Kind, t.Goal, t.Summary, t.Description, t.KcalAdjustmentPct, t.ProteinPct, t.CarbPct, t.FatPct,
        t.IsPublished, t.SortOrder, t.Plan.Items.Count, t.Plan.UpdatedAt);

    private static TemplateCard ToCard(MealPlanTemplate t, PersonalTargets? personal) =>
        new(t.Id, t.Plan!.Name, t.Goal, t.Summary, t.Plan.Kind, t.ProteinPct, t.CarbPct, t.FatPct, personal, t.ImageUrl);

    internal static ProgramDto ToProgram(PlanProgram x, List<TrackingEndpoints.WeightPoint> weights, DateOnly today, NutritionSettings s)
    {
        var totalDays = x.EndDate.DayNumber - x.StartDate.DayNumber + 1;
        var day = Math.Clamp(today.DayNumber - x.StartDate.DayNumber + 1, 0, totalDays);
        var finished = today > x.EndDate;
        var latest = weights.Count > 0 ? weights[^1] : null;
        double? change = latest is null ? null : Math.Round(latest.WeightKg - x.StartWeightKg, 2);

        double? expMin = null, expMax = null, endMin = null, endMax = null;
        var status = ProgramStatus.NoData;
        if (x.WeeklyMinKg is { } wMin && x.WeeklyMaxKg is { } wMax)
        {
            endMin = Math.Round(wMin * totalDays / 7.0, 2);
            endMax = Math.Round(wMax * totalDays / 7.0, 2);
            if (latest is not null && latest.Date > x.StartDate && change is { } c)
            {
                var weeks = (latest.Date.DayNumber - x.StartDate.DayNumber) / 7.0;
                expMin = Math.Round(wMin * weeks, 2);
                expMax = Math.Round(wMax * weeks, 2);
                var tol = s.ProjectionToleranceKg;
                if (c >= expMin - tol && c <= expMax + tol) status = ProgramStatus.OnTrack;
                else
                {
                    var direction = Math.Sign(wMax + wMin);
                    var mid = (expMin.Value + expMax.Value) / 2;
                    status = (c - mid) * direction > 0 ? ProgramStatus.Ahead : ProgramStatus.Behind;
                }
            }
        }
        else if (latest is not null && latest.Date > x.StartDate && change is { } c)
            status = Math.Abs(c) <= s.ProjectionMaintainToleranceKg ? ProgramStatus.OnTrack : ProgramStatus.Drifting;

        return new ProgramDto(
            x.Id, x.TemplateName, x.Goal, x.Duration, x.StartDate, x.EndDate, day, totalDays, finished,
            Math.Round(x.MaintenanceKcal), Math.Round(x.TargetKcal), x.StartWeightKg, latest?.WeightKg, change,
            expMin, expMax, endMin, endMax, status, x.MealPlanId, x.TemplateId, weights);
    }
}
