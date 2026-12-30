using IamNutrition.Api.Auth;
using IamNutrition.Api.Billing;
using IamNutrition.Api.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// Administration: business dashboard, team (admin / content / pro roles) and the log of admin actions.
/// Counts only: no member's health data leaves this API through here (Law 25).
/// </summary>
public static class AdminEndpoints
{
    public sealed record CountWindow(int Total, int Last7, int Last30);
    public sealed record PremiumStats(int Active, int Trialing, int PastDue, int Canceling, int Canceled30, decimal Mrr, int Monthly, int SixMonths, int Yearly, int Other);
    public sealed record ActiveStats(int Day, int Week, int Month);
    public sealed record AiStats(int PhotosToday, int SentencesToday, int RecipesToday, int Photos30, int Sentences30, int Recipes30, decimal Cost30Usd = 0);
    public sealed record DayCount(DateOnly Date, int Count);
    /// <summary>Testers = tester accounts, left out of Users, Profiles, Active and Signups.</summary>
    public sealed record Dashboard(CountWindow Users, int Profiles, PremiumStats Premium, ActiveStats Active, AiStats Ai, int Pros, int PendingProRequests, List<DayCount> Signups, int Testers = 0, int OpenErrors = 0);

    /// <summary>
    /// How far the accounts created in the last <c>Days</c> days went. Counts only (Law 25): no name, no health data.
    /// Testers and accounts with a role (team, pros) are left out. Each count is out of <c>SignedUp</c>, except
    /// <c>MatureBack</c>, which is out of <c>Mature</c>: the accounts old enough (14 days) to have had a second week.
    /// </summary>
    public sealed record Funnel(int Days, int SignedUp, int Profile, int FirstFood, int SecondDay, int Checkout, int Premium, int Mature, int MatureBack, int ShopCheckout = 0);

    /// <summary>
    /// The business over the last <c>Days</c> days. Collected and refunded amounts are before taxes, as Stripe confirmed them. Mrr is
    /// not money received: it is what the running subscriptions bring in a month (a yearly plan counts for a twelfth), Arr twelve times that.
    /// Testers, the team and the pros are left out. TestMode: Stripe's sandbox, so none of it is real money. Since: the first fact on record.
    /// </summary>
    public sealed record CommerceView(int Days, DateTimeOffset? Since, bool TestMode, decimal Mrr, decimal Arr, decimal? RevenuePerSubscriber, int Subscribers,
        JourneyStats Premium, JourneyStats Shop, List<PlanCount> Plans, int Renewals, int Changes, int Cancellations, int Reactivations, int Expirations, ChurnStats Churn);
    /// <summary>
    /// Subscriptions that ended in the period. Rate: out of all those that ran at some point in it (still running + ended), so it is never
    /// above 100 % and does not depend on how many joined before these records began. Null when there were none. Asked: the
    /// member had asked to stop; the others ended on an unpaid renewal, by the team, or with the account.
    /// </summary>
    public sealed record ChurnStats(int Ended, int Asked, decimal? Rate, List<PlanChurn> Plans);
    public sealed record PlanChurn(string Plan, int Running, int Ended);
    /// <summary>Started: people (Premium) or carts (shop) that opened a payment page; Finished: those among them that then paid. Failed: payments declined.</summary>
    public sealed record JourneyStats(int Started, int Finished, int Purchases, long CollectedCents, long RefundedCents, int Failed);
    public sealed record PlanCount(string Plan, int Purchases);

    public sealed record TeamMember(string Email, List<string> Roles, bool EmailConfirmed, DateTimeOffset CreatedAt, bool IsMe);
    public sealed record RolesRequest(List<string> Roles);
    public sealed record AuditDto(DateTimeOffset At, string ActorEmail, string Action, string Target, string? Details);

    /// <summary>free · premium · trial · offered · past_due · canceled</summary>
    public sealed record MemberRow(Guid Id, string Email, string? FirstName, DateTimeOffset CreatedAt, bool EmailConfirmed, List<string> Roles, string Access, DateTimeOffset? LastActiveAt, bool IsTester = false);
    public sealed record MemberPage(List<MemberRow> Items, int Total, int Page, int PageSize);
    public sealed record MemberSubscription(string Status, string? Plan, DateTimeOffset? CurrentPeriodEnd, bool CancelAtPeriodEnd, string? StripeCustomerId, string? StripeUrl);
    public sealed record MemberActivity(int DaysLogged30, int Entries30, int WeighIns, bool HasProfile, bool FollowsPlan, DateTimeOffset? LastActiveAt);
    public sealed record MemberDetail(MemberRow Member, MemberSubscription? Subscription, DateTimeOffset? OfferedPremiumUntil, string? OfferedPremiumNote, MemberActivity Activity, List<AuditDto> History);
    public sealed record OfferRequest(DateOnly Until, string? Note);
    public sealed record FeatureDto(string Code, string Label, string Description, bool Premium, bool DefaultPremium, int? DailyLimit, int? DefaultLimit);
    public sealed record FeatureUpdate(bool Premium, int? DailyLimit);

    public static void MapAdmin(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/admin").WithTags("Admin").RequireAuthorization(Policies.Admin);

        g.MapGet("/dashboard", async (AppDbContext db, IOptions<StripeOptions> stripe, IOptions<IamNutrition.Api.MealPhoto.MealPhotoOptions> ai, TimeProvider clock, CancellationToken ct) =>
        {
            var now = clock.GetUtcNow();
            var d7 = now.AddDays(-7); var d30 = now.AddDays(-30); var d1 = now.AddDays(-1);
            // Tester accounts are not members: they stay out of the counts.
            var real = db.Users.Where(u => !u.IsTester);
            var testers = await db.Users.CountAsync(u => u.IsTester, ct);
            var users = new CountWindow(
                await real.CountAsync(ct),
                await real.CountAsync(u => u.CreatedAt >= d7, ct),
                await real.CountAsync(u => u.CreatedAt >= d30, ct));
            var profiles = await db.Profiles.CountAsync(p => p.UserId != null && real.Any(u => u.Id == p.UserId), ct);

            // Testers, the team and the pros may hold a subscription: it is not revenue.
            var subs = await db.Subscriptions.AsNoTracking().Where(s => s.LiveMode == stripe.Value.IsLive && real.Any(u => u.Id == s.UserId) && !db.UserRoles.Any(r => r.UserId == s.UserId)).ToListAsync(ct);
            var live = subs.Where(s => s.IsPremium(now)).ToList();
            var prices = stripe.Value.Prices;
            int Count(string plan) => live.Count(s => prices.PlanFor(s.StripePriceId) == plan);
            int monthly = Count("monthly"), six = Count("six_months"), yearly = Count("yearly");
            var other = live.Count - monthly - six - yearly;
            var mrr = Mrr(live, prices);
            var premium = new PremiumStats(
                live.Count(s => s.Status == "active"), live.Count(s => s.Status == "trialing"),
                subs.Count(s => s.Status == "past_due"), live.Count(s => s.CancelAtPeriodEnd),
                subs.Count(s => s.Status == "canceled" && s.UpdatedAt >= d30), Math.Round(mrr, 2), monthly, six, yearly, other);

            async Task<int> ActiveSince(DateTimeOffset since) =>
                await db.FoodLog.Where(e => e.CreatedAt >= since && !db.Profiles.Any(p => p.Id == e.ProfileId && db.Users.Any(u => u.Id == p.UserId && u.IsTester)))
                    .Select(e => e.ProfileId).Distinct().CountAsync(ct);
            var active = new ActiveStats(await ActiveSince(d1), await ActiveSince(d7), await ActiveSince(d30));

            var ai30 = new AiStats(
                await db.MealPhotoUsages.CountAsync(x => !x.FromText && x.CreatedAt >= d1, ct),
                await db.MealPhotoUsages.CountAsync(x => x.FromText && x.CreatedAt >= d1, ct),
                await db.RecipeIdeaUsages.CountAsync(x => x.CreatedAt >= d1, ct),
                await db.MealPhotoUsages.CountAsync(x => !x.FromText && x.CreatedAt >= d30, ct),
                await db.MealPhotoUsages.CountAsync(x => x.FromText && x.CreatedAt >= d30, ct),
                await db.RecipeIdeaUsages.CountAsync(x => x.CreatedAt >= d30, ct));
            ai30 = ai30 with { Cost30Usd = Math.Round(ai30.Photos30 * ai.Value.CostPhotoUsd + ai30.Sentences30 * ai.Value.CostTextUsd + ai30.Recipes30 * ai.Value.CostRecipeUsd, 2) };

            var proRole = await db.Roles.Where(r => r.Name == Roles.Pro).Select(r => r.Id).FirstOrDefaultAsync(ct);
            var pros = await db.UserRoles.CountAsync(ur => ur.RoleId == proRole, ct);
            var pending = await db.ProAccessRequests.CountAsync(r => r.GrantedAt == null, ct);

            var start = DateOnly.FromDateTime(now.UtcDateTime).AddDays(-29);
            var created = await real.Where(u => u.CreatedAt >= d30.AddDays(-1)).Select(u => u.CreatedAt).ToListAsync(ct);
            var byDay = created.GroupBy(c => DateOnly.FromDateTime(c.UtcDateTime)).ToDictionary(x => x.Key, x => x.Count());
            var signups = Enumerable.Range(0, 30).Select(i => start.AddDays(i)).Select(day => new DayCount(day, byDay.GetValueOrDefault(day))).ToList();

            return Results.Ok(new Dashboard(users, profiles, premium, active, ai30, pros, pending, signups, testers,
                await db.ErrorReports.CountAsync(x => x.ResolvedAt == null && x.LastAt >= now.AddDays(-IamNutrition.Api.Errors.ErrorLogWriter.KeepDays), ct)));
        });

        // Where new members stop: account, profile, first food, a second day, a Premium payment opened, a shop checkout opened, Premium, back in week 2.
        g.MapGet("/funnel", async (int? days, AppDbContext db, IOptions<StripeOptions> stripe, TimeProvider clock, CancellationToken ct) =>
        {
            var isLive = stripe.Value.IsLive; // the sandbox and real payments are never counted together
            var span = days is 7 or 30 or 90 ? days.Value : 30;
            var now = clock.GetUtcNow();
            var from = now.AddDays(-span);
            var cohort = await db.Users.AsNoTracking()
                .Where(u => !u.IsTester && u.CreatedAt >= from && !db.UserRoles.Any(r => r.UserId == u.Id))
                .Select(u => new { u.Id, u.CreatedAt }).ToListAsync(ct);
            var ids = cohort.Select(u => u.Id).ToList();
            var profiles = await db.Profiles.AsNoTracking().Where(p => p.UserId != null && ids.Contains(p.UserId.Value))
                .Select(p => new { p.Id, UserId = p.UserId!.Value }).ToListAsync(ct);
            var pids = profiles.Select(p => p.Id).ToList();
            // The days each profile was active: a food logged or an exercise done (the same rule as the streak).
            var food = await db.FoodLog.AsNoTracking().Where(e => pids.Contains(e.ProfileId)).Select(e => new { e.ProfileId, e.Date }).Distinct().ToListAsync(ct);
            var move = await db.WorkoutLog.AsNoTracking().Where(e => pids.Contains(e.ProfileId)).Select(e => new { e.ProfileId, e.Date }).Distinct().ToListAsync(ct);
            var active = food.Concat(move).GroupBy(x => x.ProfileId).ToDictionary(x => x.Key, x => x.Select(d => d.Date).ToHashSet());
            var subs = await db.Subscriptions.AsNoTracking().Where(s => s.LiveMode == isLive && ids.Contains(s.UserId)).ToListAsync(ct);

            // Premium and the shop are two journeys. A subscription without its "opened" fact is older than these counts: it did open one.
            var opened = await db.CommerceEvents.AsNoTracking().Where(e => e.Live == isLive && e.UserId != null && ids.Contains(e.UserId.Value) && (e.Name == CommerceEvent.PremiumCheckout || e.Name == CommerceEvent.ShopCheckout))
                .Select(e => new { UserId = e.UserId!.Value, e.Shop }).Distinct().ToListAsync(ct);
            var premiumOpened = opened.Where(e => !e.Shop).Select(e => e.UserId).Union(subs.Where(s => s.StripeSubscriptionId != null).Select(s => s.UserId)).Count();

            // Back in the second week: active between the 8th and the 14th day, for accounts that are at least 14 days old.
            var profileOf = profiles.GroupBy(p => p.UserId).ToDictionary(x => x.Key, x => x.First().Id);
            var mature = cohort.Where(u => u.CreatedAt <= now.AddDays(-14)).ToList();
            var back = mature.Count(u =>
            {
                if (!profileOf.TryGetValue(u.Id, out var pid) || !active.TryGetValue(pid, out var dates)) return false;
                var first = RecapEndpoints.FirstDay(u.CreatedAt);
                return dates.Any(d => d >= first.AddDays(7) && d <= first.AddDays(13));
            });

            return Results.Ok(new Funnel(span, cohort.Count, profiles.Select(p => p.UserId).Distinct().Count(),
                food.Select(x => x.ProfileId).Distinct().Count(), active.Values.Count(d => d.Count >= 2),
                premiumOpened, subs.Where(s => s.IsPremium(now)).Select(s => s.UserId).Distinct().Count(),
                mature.Count, back, opened.Count(e => e.Shop)));
        });

        // The money and the subscriptions, Premium and the shop apart. Counts only.
        g.MapGet("/commerce", async (int? days, AppDbContext db, IOptions<StripeOptions> stripe, TimeProvider clock, CancellationToken ct) =>
        {
            var span = days is 7 or 30 or 90 ? days.Value : 30;
            var now = clock.GetUtcNow();
            var from = now.AddDays(-span);
            var left = (await db.Users.Where(u => u.IsTester || db.UserRoles.Any(r => r.UserId == u.Id)).Select(u => u.Id).ToListAsync(ct)).ToHashSet();
            // One mode at a time: with a live key, nothing from the sandbox, not even the starting date.
            var isLive = stripe.Value.IsLive;
            var facts = db.CommerceEvents.AsNoTracking().Where(e => e.Live == isLive);
            var events = (await facts.Where(e => e.At >= from && !e.Internal && !e.Pending).ToListAsync(ct)).Where(e => e.UserId is not { } u || !left.Contains(u)).ToList();
            var since = await facts.MinAsync(e => (DateTimeOffset?)e.At, ct);
            int Count(string name) => events.Count(e => e.Name == name);

            long Net(bool shop, Func<CommerceEvent, bool> which) => events.Where(e => e.Shop == shop && which(e)).Sum(e => e.AmountCents - e.TaxCents);
            JourneyStats Journey(bool shop, string started, string purchase)
            {
                var opened = events.Where(e => e.Name == started).ToList();
                var bought = events.Where(e => e.Name == purchase).ToList();
                // Premium: a member may open the page several times (another duration, another day), one person, one journey. The shop: each cart
                // is its own, so a one-click order never passes for the cart left the day before.
                string Who(CommerceEvent e) => shop ? e.Source : e.UserId?.ToString() ?? e.Source;
                var people = opened.GroupBy(Who).ToDictionary(x => x.Key, x => x.Min(e => e.At));
                var finished = people.Count(p => bought.Any(b => Who(b) == p.Key && b.At >= p.Value.AddMinutes(-1)));
                return new(people.Count, finished, bought.Count, Net(shop, e => Commerce.Sales.Contains(e.Name)), Net(shop, e => e.Name == CommerceEvent.Refund), events.Count(e => e.Shop == shop && e.Name == CommerceEvent.PaymentFailed));
            }

            var prices = stripe.Value.Prices;
            var live = (await db.Subscriptions.AsNoTracking().Where(s => s.LiveMode == isLive).ToListAsync(ct)).Where(s => s.Status == "active" && s.IsPremium(now) && !left.Contains(s.UserId)).ToList();
            var mrr = Mrr(live, prices);
            var plans = events.Where(e => e.Name == CommerceEvent.PremiumPurchase && e.Plan != null).GroupBy(e => e.Plan!).Select(x => new PlanCount(x.Key, x.Count())).ToList();

            // Who left. The request to stop is often older than the period, so it is looked for in all the records, by subscription.
            var ended = events.Where(e => e.Name == CommerceEvent.Expired).ToList();
            var endedIds = ended.Select(e => e.Source).Distinct().ToList();
            var asked = (await facts.Where(e => endedIds.Contains(e.Source) && (e.Name == CommerceEvent.Cancelled || e.Name == CommerceEvent.Reactivated)).Select(e => new { e.Source, e.Name, e.At }).ToListAsync(ct))
                .GroupBy(e => e.Source).Count(x => x.OrderBy(e => e.At).Last().Name == CommerceEvent.Cancelled);
            var byPlan = new[] { "monthly", "six_months", "yearly" }.Select(p => new PlanChurn(p, live.Count(s => prices.PlanFor(s.StripePriceId) == p), ended.Where(e => e.Plan == p).Select(e => e.Source).Distinct().Count())).ToList();
            var churn = new ChurnStats(endedIds.Count, asked, live.Count + endedIds.Count > 0 ? Math.Round(endedIds.Count * 100m / (live.Count + endedIds.Count), 1) : null, byPlan);
            return Results.Ok(new CommerceView(span, since, stripe.Value.IsTestMode, Math.Round(mrr, 2), Math.Round(mrr * 12, 2), live.Count > 0 ? Math.Round(mrr / live.Count, 2) : null, live.Count,
                Journey(false, CommerceEvent.PremiumCheckout, CommerceEvent.PremiumPurchase), Journey(true, CommerceEvent.ShopCheckout, CommerceEvent.ShopPurchase), plans,
                Count(CommerceEvent.Renewed), Count(CommerceEvent.Changed), Count(CommerceEvent.Cancelled), Count(CommerceEvent.Reactivated), Count(CommerceEvent.Expired), churn));
        });

        // ---------- Team: who has a role ----------
        g.MapGet("/team", async (HttpContext http, AppDbContext db, CancellationToken ct) =>
        {
            var me = http.User.UserId();
            var rows = await (from ur in db.UserRoles
                              join r in db.Roles on ur.RoleId equals r.Id
                              join u in db.Users on ur.UserId equals u.Id
                              select new { u.Id, u.Email, u.EmailConfirmed, u.CreatedAt, Role = r.Name! }).ToListAsync(ct);
            var list = rows.GroupBy(x => x.Id).Select(x => new TeamMember(x.First().Email ?? "", x.Select(y => y.Role).OrderBy(y => y).ToList(),
                    x.First().EmailConfirmed, x.First().CreatedAt, x.Key == me))
                .OrderByDescending(m => m.Roles.Contains(Roles.Admin)).ThenBy(m => m.Email).ToList();
            return Results.Ok(list);
        });

        // Sets the roles of an account (admin / content / pro). Guards: confirmed email to receive a role,
        // you cannot take away your own admin role, and there is always at least one admin.
        g.MapPut("/team/{email}", async (string email, RolesRequest r, HttpContext http, AppDbContext db, UserManager<AppUser> users) =>
        {
            var wanted = (r.Roles ?? []).Distinct().ToList();
            if (wanted.Any(x => !Roles.All.Contains(x))) return Results.Problem("Rôle inconnu.", statusCode: 400);
            var user = await users.FindByEmailAsync(email.Trim());
            if (user is null) return Results.Problem("Aucun compte avec ce courriel. La personne doit d'abord s'inscrire.", statusCode: 404);
            var current = (await users.GetRolesAsync(user)).ToList();
            var add = wanted.Except(current).ToList();
            var remove = current.Except(wanted).ToList();
            if (add.Count > 0 && !user.EmailConfirmed) return Results.Problem("Le courriel de ce compte n'est pas encore confirmé.", statusCode: 409);
            if (remove.Contains(Roles.Admin))
            {
                if (user.Id == http.User.UserId()) return Results.Problem("Tu ne peux pas retirer ton propre accès admin.", statusCode: 409);
                if ((await users.GetUsersInRoleAsync(Roles.Admin)).Count <= 1) return Results.Problem("Il doit toujours rester au moins un admin.", statusCode: 409);
            }
            if (add.Count > 0) await users.AddToRolesAsync(user, add);
            if (remove.Count > 0)
            {
                await users.RemoveFromRolesAsync(user, remove);
                await users.UpdateSecurityStampAsync(user); // open sessions lose the access within a minute (SecurityStamp check)
            }
            foreach (var x in add) await AuditAsync(db, http, "role.add", user.Email ?? email, x);
            foreach (var x in remove) await AuditAsync(db, http, "role.remove", user.Email ?? email, x);
            return Results.Ok(new { roles = wanted });
        });

        MapMembers(g);

        // ---------- Forfaits: Free or Premium per feature, daily limits ----------
        g.MapGet("/features", async (FeatureStore store, IOptions<IamNutrition.Api.MealPhoto.MealPhotoOptions> o) =>
        {
            var now = await store.AllAsync();
            return Results.Ok(Features.All.Select(f => new FeatureDto(f.Code, f.Label, f.Description, now[f.Code].Premium, f.DefaultPremium, now[f.Code].DailyLimit, f.DefaultLimit(o.Value))));
        });

        g.MapPut("/features/{code}", async (string code, FeatureUpdate r, HttpContext http, AppDbContext db, FeatureStore store, TimeProvider clock) =>
        {
            var def = Features.All.FirstOrDefault(f => f.Code == code);
            if (def is null) return Results.NotFound();
            if (r.DailyLimit is { } l && (l < 1 || l > 500)) return Results.Problem("La limite doit être entre 1 et 500 par jour.", statusCode: 400);
            var before = (await store.AllAsync())[code];
            var row = await db.FeatureSettings.FirstOrDefaultAsync(x => x.Code == code);
            if (row is null) db.FeatureSettings.Add(row = new FeatureSetting { Code = code });
            row.Premium = r.Premium;
            row.DailyLimit = before.DailyLimit is null ? null : r.DailyLimit ?? before.DailyLimit;
            row.UpdatedAt = clock.GetUtcNow();
            await db.SaveChangesAsync();
            store.Invalidate();
            if (before.Premium != r.Premium) await AuditAsync(db, http, r.Premium ? "feature.premium" : "feature.free", def.Label);
            if (before.DailyLimit != row.DailyLimit) await AuditAsync(db, http, "feature.limit", def.Label, $"{before.DailyLimit} → {row.DailyLimit} par jour");
            return Results.NoContent();
        });

        g.MapGet("/audit", async (int? take, AppDbContext db, CancellationToken ct) =>
        {
            var n = Math.Clamp(take ?? 100, 1, 500);
            var list = await db.AdminAudit.AsNoTracking().OrderByDescending(x => x.At).Take(n)
                .Select(x => new AuditDto(x.At, x.ActorEmail, x.Action, x.Target, x.Details)).ToListAsync(ct);
            var names = await StudioEndpoints.NamesAsync(db, list.Where(x => x.Action.StartsWith("studio.")).Select(x => x.Target), ct);
            return Results.Ok(list.Select(x => x with { Target = names.GetValueOrDefault(x.Target) ?? x.Target }));
        });
    }

    private static void MapMembers(RouteGroupBuilder g)
    {
        // Search by email or first name; filter by access. 50 per page, newest first.
        g.MapGet("/members", async (string? q, string? access, int? page, AppDbContext db, IOptions<StripeOptions> stripe, TimeProvider clock, CancellationToken ct) =>
        {
            var now = clock.GetUtcNow();
            var users = db.Users.AsNoTracking().AsQueryable();
            var term = (q ?? "").Trim().ToLower();
            if (term.Length > 0)
                users = users.Where(u => u.Email!.ToLower().Contains(term) || db.Profiles.Any(p => p.UserId == u.Id && p.FirstName.ToLower().Contains(term)));
            var subs = db.Subscriptions.AsNoTracking();
            users = access switch
            {
                "premium" => users.Where(u => subs.Any(s => s.UserId == u.Id && (s.Status == "active" || s.Status == "trialing") && (s.CurrentPeriodEnd == null || s.CurrentPeriodEnd > now)) || u.OfferedPremiumUntil > now),
                "offered" => users.Where(u => u.OfferedPremiumUntil > now),
                "past_due" => users.Where(u => subs.Any(s => s.UserId == u.Id && s.Status == "past_due")),
                "free" => users.Where(u => !(u.OfferedPremiumUntil > now) && !subs.Any(s => s.UserId == u.Id && (s.Status == "active" || s.Status == "trialing") && (s.CurrentPeriodEnd == null || s.CurrentPeriodEnd > now))),
                "testers" => users.Where(u => u.IsTester),
                _ => users,
            };
            var total = await users.CountAsync(ct);
            const int size = 50;
            var p = Math.Max(1, page ?? 1);
            var list = await users.OrderByDescending(u => u.CreatedAt).Skip((p - 1) * size).Take(size).ToListAsync(ct);
            return Results.Ok(new MemberPage(await RowsAsync(db, list, now, ct), total, p, size));
        });

        g.MapGet("/members/{id:guid}", async (Guid id, AppDbContext db, IOptions<StripeOptions> stripe, TimeProvider clock, CancellationToken ct) =>
        {
            var now = clock.GetUtcNow();
            var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == id, ct);
            if (user is null) return Results.NotFound();
            var row = (await RowsAsync(db, [user], now, ct))[0];
            var sub = await db.Subscriptions.AsNoTracking().FirstOrDefaultAsync(s => s.UserId == id, ct);
            var o = stripe.Value;
            var test = o.SecretKey.StartsWith("sk_test") || o.SecretKey.StartsWith("rk_test");
            var subDto = sub is null ? null : new MemberSubscription(sub.Status, o.Prices.PlanFor(sub.StripePriceId), sub.CurrentPeriodEnd, sub.CancelAtPeriodEnd,
                sub.StripeCustomerId.Length > 0 ? sub.StripeCustomerId : null,
                sub.StripeCustomerId.StartsWith("cus_") ? $"https://dashboard.stripe.com/{(test ? "test/" : "")}customers/{sub.StripeCustomerId}" : null);
            var profile = await db.Profiles.AsNoTracking().Where(p => p.UserId == id).Select(p => new { p.Id, p.FollowedPlanId }).FirstOrDefaultAsync(ct);
            var since = DateOnly.FromDateTime(now.UtcDateTime).AddDays(-30);
            // Counts only: the admin never sees what a member ate or weighs (Law 25).
            var activity = profile is null ? new MemberActivity(0, 0, 0, false, false, row.LastActiveAt) : new MemberActivity(
                await db.FoodLog.Where(e => e.ProfileId == profile.Id && e.Date >= since).Select(e => e.Date).Distinct().CountAsync(ct),
                await db.FoodLog.CountAsync(e => e.ProfileId == profile.Id && e.Date >= since, ct),
                await db.WeightLog.CountAsync(w => w.ProfileId == profile.Id, ct),
                true, profile.FollowedPlanId != null, row.LastActiveAt);
            var email = user.Email ?? "";
            var history = await db.AdminAudit.AsNoTracking().Where(a => a.Target == email).OrderByDescending(a => a.At).Take(20)
                .Select(a => new AuditDto(a.At, a.ActorEmail, a.Action, a.Target, a.Details)).ToListAsync(ct);
            return Results.Ok(new MemberDetail(row, subDto, user.OfferedPremiumUntil, user.OfferedPremiumNote, activity, history));
        });

        // Premium offered (testers, partners): no Stripe, until a date (at most 2 years).
        g.MapPut("/members/{id:guid}/offer", async (Guid id, OfferRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var user = await db.Users.FirstOrDefaultAsync(u => u.Id == id);
            if (user is null) return Results.NotFound();
            var today = DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
            if (r.Until <= today || r.Until > today.AddYears(2)) return Results.Problem("Choisis une date de fin dans les 2 prochaines années.", statusCode: 400);
            var note = string.IsNullOrWhiteSpace(r.Note) ? null : r.Note.Trim()[..Math.Min(200, r.Note.Trim().Length)];
            user.OfferedPremiumUntil = new DateTimeOffset(r.Until.ToDateTime(new TimeOnly(23, 59)), TimeSpan.Zero);
            user.OfferedPremiumNote = note;
            await db.SaveChangesAsync();
            await AuditAsync(db, http, "premium.offer", user.Email ?? "", $"jusqu'au {r.Until:yyyy-MM-dd}{(note is null ? "" : $" · {note}")}");
            return Results.NoContent();
        });

        g.MapDelete("/members/{id:guid}/offer", async (Guid id, HttpContext http, AppDbContext db) =>
        {
            var user = await db.Users.FirstOrDefaultAsync(u => u.Id == id);
            if (user is null) return Results.NotFound();
            user.OfferedPremiumUntil = null;
            user.OfferedPremiumNote = null;
            await db.SaveChangesAsync();
            await AuditAsync(db, http, "premium.revoke", user.Email ?? "");
            return Results.NoContent();
        });

        // Sends the member the usual "reset your password" email (the admin never sets or sees a password).
        g.MapPost("/members/{id:guid}/password-reset", async (Guid id, HttpContext http, AppDbContext db, UserManager<AppUser> users, IamNutrition.Api.Email.IEmailService email, IConfiguration config) =>
        {
            var user = await users.FindByIdAsync(id.ToString());
            if (user?.Email is not { } to) return Results.NotFound();
            var token = await users.GeneratePasswordResetTokenAsync(user);
            var code = Microsoft.AspNetCore.WebUtilities.WebEncoders.Base64UrlEncode(System.Text.Encoding.UTF8.GetBytes(token));
            var link = $"{IamNutrition.Api.Email.IdentityEmailSender.WebUrl(config)}/reinitialiser?courriel={Uri.EscapeDataString(to)}&code={code}";
            await email.SendAsync(IamNutrition.Api.Email.EmailTemplates.PasswordReset(to, link));
            await AuditAsync(db, http, "member.password-reset", to);
            return Results.Accepted();
        });

        // Refreshes the subscription from Stripe (after a change made in the Stripe dashboard).
        g.MapPost("/members/{id:guid}/stripe-sync", async (Guid id, HttpContext http, AppDbContext db, IOptions<StripeOptions> opt, Stripe.IStripeClient stripe) =>
        {
            if (!opt.Value.IsConfigured) return Results.Problem("Stripe n'est pas configuré.", statusCode: 503);
            var sub = await db.Subscriptions.FirstOrDefaultAsync(s => s.UserId == id);
            if (sub?.StripeSubscriptionId is not { Length: > 0 } sid) return Results.Problem("Aucun abonnement Stripe pour ce membre.", statusCode: 404);
            try { await BillingEndpoints.SyncAsync(db, await new Stripe.SubscriptionService(stripe).GetAsync(sid)); }
            catch (Stripe.StripeException) { return Results.Problem("Stripe ne répond pas pour le moment.", statusCode: 502); }
            return Results.NoContent();
        });

        // Permanent deletion (Law 25 request, spam). Not yourself, not an admin, and a running subscription is cancelled in Stripe first.
        g.MapDelete("/members/{id:guid}", async (Guid id, HttpContext http, AppDbContext db, UserManager<AppUser> users, TimeProvider clock, IBillingGateway billing, CancellationToken ct) =>
        {
            if (id == http.User.UserId()) return Results.Problem("Tu ne peux pas supprimer ton propre compte ici.", statusCode: 409);
            var user = await users.FindByIdAsync(id.ToString());
            if (user is null) return Results.NotFound();
            if (await users.IsInRoleAsync(user, Roles.Admin)) return Results.Problem("Retire d'abord l'accès admin de ce compte.", statusCode: 409);
            return await MemberLock.RunAsync(db, id, async () =>
            {
                switch (await AccountEndpoints.ReleaseAsync(db, billing, id, clock.GetUtcNow(), ct))
                {
                    case AccountEndpoints.Release.StillPaying: return Results.Problem("Cet abonnement Stripe est encore actif : annule-le, puis supprime le compte.", statusCode: 409);
                    case AccountEndpoints.Release.Unknown: return Results.Problem("Stripe n'a pas confirmé que l'abonnement est arrêté. Le compte n'est pas supprimé. Réessaie dans quelques minutes.", statusCode: 502);
                }
                var email = user.Email ?? id.ToString();
                if (!await AccountEndpoints.DeleteUserAsync(db, users, user)) return Results.Problem("La suppression n'a pas fonctionné.", statusCode: 500);
                await AuditAsync(db, http, "member.delete", email);
                return Results.NoContent();
            }, ct);
        });
    }

    private static async Task<List<MemberRow>> RowsAsync(AppDbContext db, List<AppUser> list, DateTimeOffset now, CancellationToken ct)
    {
        var ids = list.Select(u => u.Id).ToList();
        var profiles = await db.Profiles.AsNoTracking().Where(p => p.UserId != null && ids.Contains(p.UserId.Value))
            .Select(p => new { UserId = p.UserId!.Value, p.Id, p.FirstName }).ToListAsync(ct);
        var pids = profiles.Select(p => p.Id).ToList();
        var last = await db.FoodLog.Where(e => pids.Contains(e.ProfileId)).GroupBy(e => e.ProfileId)
            .Select(x => new { x.Key, At = x.Max(e => e.CreatedAt) }).ToListAsync(ct);
        var subs = await db.Subscriptions.AsNoTracking().Where(s => ids.Contains(s.UserId)).ToListAsync(ct);
        var roles = await (from ur in db.UserRoles join r in db.Roles on ur.RoleId equals r.Id where ids.Contains(ur.UserId) select new { ur.UserId, r.Name }).ToListAsync(ct);
        return list.Select(u =>
        {
            var p = profiles.FirstOrDefault(x => x.UserId == u.Id);
            var s = subs.FirstOrDefault(x => x.UserId == u.Id);
            var access = s is not null && s.IsPremium(now) ? (s.Status == "trialing" ? "trial" : "premium")
                : u.OfferedPremiumUntil > now ? "offered"
                : s?.Status == "past_due" ? "past_due"
                : s?.Status == "canceled" ? "canceled" : "free";
            return new MemberRow(u.Id, u.Email ?? "", string.IsNullOrWhiteSpace(p?.FirstName) ? null : p!.FirstName, u.CreatedAt, u.EmailConfirmed,
                roles.Where(r => r.UserId == u.Id).Select(r => r.Name!).ToList(), access, p is null ? null : last.FirstOrDefault(l => l.Key == p.Id)?.At, u.IsTester);
        }).ToList();
    }

    /// <summary>What the running subscriptions bring in a month: a yearly plan counts for a twelfth. Trials and unknown prices count for nothing.</summary>
    private static decimal Mrr(IEnumerable<IamNutrition.Api.Data.Subscription> live, StripePrices prices) => live.Where(s => s.Status == "active").Sum(s => prices.PlanFor(s.StripePriceId) switch
    {
        "monthly" => prices.MonthlyAmount,
        "six_months" => prices.SixMonthsAmount / 6,
        "yearly" => prices.YearlyAmount / 12,
        _ => 0m,
    });

    /// <summary>Records an admin action. Details: no personal health data (Law 25).</summary>
    internal static async Task AuditAsync(AppDbContext db, HttpContext http, string action, string target, string? details = null)
    {
        var id = http.User.UserId();
        var email = await db.Users.Where(u => u.Id == id).Select(u => u.Email).FirstOrDefaultAsync() ?? "";
        db.AdminAudit.Add(new AdminAuditEntry { ActorUserId = id, ActorEmail = email, Action = action, Target = target, Details = details });
        await db.SaveChangesAsync();
    }
}
