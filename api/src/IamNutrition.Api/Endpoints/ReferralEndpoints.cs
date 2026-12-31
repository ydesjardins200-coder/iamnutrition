using System.Globalization;
using System.Text;
using IamNutrition.Api.Auth;
using IamNutrition.Api.Billing;
using IamNutrition.Api.Data;
using IamNutrition.Api.Email;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// Pros' promo codes (influencer model): a pro gives a code or a link to a new member; the member's payments
/// (subscription, shop) credit the pro with a commission at the rates of Admin › Ristournes. Accepting a pro's invitation counts like
/// their code, for a member no pro referred yet. A pro set "sans ristourne" is never credited.
/// The code only says "came through this pro": it shares none of the member's data (Law 25).
/// </summary>
public static class ReferralEndpoints
{
    /// <summary>OwedCents is negative when a refund came after the payout: it is taken off the next one. RefundedCents: commission taken back, included in the others.</summary>
    public sealed record Totals(long SubscriptionCents, long ShopCents, long OwedCents, long PaidCents, long RefundedCents = 0);
    public sealed record ProPromo(string Code, string Link, bool IsActive, int Members, Totals Earned, decimal SubscriptionRatePct, decimal ShopRatePct, bool NoCommission);
    public sealed record CodeRequest(string? Code);
    public sealed record CodeInfo(string ProName);
    public sealed record MyReferral(string? Code, string? ProName, DateTimeOffset? Since, Earning? Earns = null);
    /// <summary>What a pro can earn on with this member: their subscription, their shop orders. Said to the member.</summary>
    public sealed record Earning(bool Subscription, bool Shop);
    public sealed record AdminRow(Guid ProUserId, string ProName, string? Email, string? Code, bool IsActive, int Members, Totals Earned, bool NoCommission);
    public sealed record AdminView(decimal SubscriptionRatePct, decimal ShopRatePct, List<AdminRow> Pros);
    public sealed record RatesRequest(decimal SubscriptionRatePct, decimal ShopRatePct);
    public sealed record ActiveRequest(bool IsActive);
    public sealed record CommissionRequest(bool NoCommission);

    public const decimal MaxRatePct = 50m;

    public static void MapReferrals(this IEndpointRouteBuilder app)
    {
        // ---------------- Pro ----------------
        var pro = app.MapGroup("/api/pro/promo").WithTags("Pro").RequireAuthorization(Policies.Pro);

        // The pro's code, created the first time (from their name), and what it brought.
        pro.MapGet("/", async (HttpContext http, AppDbContext db, IConfiguration config) =>
        {
            var id = http.User.UserId();
            var code = await CodeOfAsync(db, id);
            return Results.Ok(await ProViewAsync(db, config, code));
        });

        // The pro picks their own code (letters and digits), as long as it is free.
        pro.MapPut("/", async (CodeRequest r, HttpContext http, AppDbContext db, IConfiguration config) =>
        {
            var wanted = Normalize(r.Code);
            if (wanted is null) return Results.Problem("Le code doit avoir de 4 à 20 lettres ou chiffres, sans espace.", statusCode: 400);
            var id = http.User.UserId();
            var code = await db.ProPromoCodes.FirstOrDefaultAsync(c => c.ProUserId == id);
            if (code is null) return Results.NotFound();
            if (code.Code != wanted)
            {
                if (await db.ProPromoCodes.AnyAsync(c => c.Code == wanted)) return Results.Problem("Ce code est déjà pris.", statusCode: 409);
                code.Code = wanted;
                await db.SaveChangesAsync();
            }
            return Results.Ok(await ProViewAsync(db, config, code));
        });

        // ---------------- Public: is this code valid? (sign-up form) ----------------
        app.MapGet("/api/promo/{code}", async (string code, AppDbContext db, UserManager<AppUser> users) =>
        {
            var c = await FindActiveAsync(db, code);
            return c is null ? Results.NotFound() : Results.Ok(new CodeInfo(await LinkEndpoints.ProNameAsync(db, users, c.ProUserId)));
        }).WithTags("Referrals").AllowAnonymous().RequireRateLimiting("public");

        // ---------------- Member ----------------
        var me = app.MapGroup("/api/account/promo").WithTags("Referrals").RequireAuthorization();

        me.MapGet("/", async (HttpContext http, AppDbContext db, UserManager<AppUser> users) =>
        {
            var id = http.User.UserId();
            var r = await db.Referrals.AsNoTracking().FirstOrDefaultAsync(x => x.UserId == id);
            return Results.Ok(r is null ? new MyReferral(null, null, null) : new MyReferral(r.Code, await LinkEndpoints.ProNameAsync(db, users, r.ProUserId), r.CreatedAt, await EarningAsync(db, id, r.ProUserId)));
        });

        // Set once: the first pro's code a member enters is the one that counts.
        me.MapPost("/", async (CodeRequest r, HttpContext http, AppDbContext db, UserManager<AppUser> users, TimeProvider clock) =>
        {
            var id = http.User.UserId();
            var c = await FindActiveAsync(db, r.Code);
            if (c is null) return Results.Problem("Ce code n'existe pas. Vérifie-le auprès de ton professionnel.", statusCode: 404);
            if (c.ProUserId == id) return Results.Problem("Tu ne peux pas utiliser ton propre code.", statusCode: 400);
            var existing = await db.Referrals.AsNoTracking().FirstOrDefaultAsync(x => x.UserId == id);
            if (existing is not null)
                return existing.ProUserId == c.ProUserId
                    ? Results.Ok(new MyReferral(existing.Code, await LinkEndpoints.ProNameAsync(db, users, existing.ProUserId), existing.CreatedAt))
                    : Results.Problem("Un code est déjà associé à ton compte.", statusCode: 409);
            var row = new Referral { UserId = id, ProUserId = c.ProUserId, Code = c.Code, ExistingSubscriptionId = await OngoingAsync(db, id), CreatedAt = clock.GetUtcNow() };
            db.Referrals.Add(row);
            try { await db.SaveChangesAsync(); }
            catch (DbUpdateException ex) when (AlreadyReferred(ex)) { return Results.Problem("Un code est déjà associé à ton compte.", statusCode: 409); } // two requests at once
            return Results.Ok(new MyReferral(row.Code, await LinkEndpoints.ProNameAsync(db, users, row.ProUserId), row.CreatedAt));
        });

        // ---------------- Admin › Ristournes ----------------
        var admin = app.MapGroup("/api/admin/referrals").WithTags("Admin").RequireAuthorization(Policies.Admin);

        admin.MapGet("/", async (AppDbContext db, CancellationToken ct) =>
        {
            var s = await SettingsAsync(db, ct);
            var codes = await db.ProPromoCodes.AsNoTracking().ToListAsync(ct);
            var ids = codes.Select(c => c.ProUserId).ToList();
            // Every pro, with or without a code yet: "sans ristourne" is set before the first member, not after.
            var people = await db.Users.AsNoTracking()
                .Where(u => ids.Contains(u.Id) || db.UserRoles.Any(x => x.UserId == u.Id && db.Roles.Any(o => o.Id == x.RoleId && o.Name == Roles.Pro)))
                .Select(u => new { u.Id, u.Email, u.ProDisplayName, u.NoCommission }).ToListAsync(ct);
            var members = await db.Referrals.AsNoTracking().GroupBy(r => r.ProUserId).Select(g => new { g.Key, N = g.Count() }).ToDictionaryAsync(g => g.Key, g => g.N, ct);
            var earned = await TotalsAsync(db, null, ct);
            var byPro = codes.ToDictionary(c => c.ProUserId);
            var rows = people.Select(u => new AdminRow(u.Id, u.ProDisplayName ?? "Professionnel", u.Email, byPro.GetValueOrDefault(u.Id)?.Code, byPro.GetValueOrDefault(u.Id)?.IsActive ?? true,
                    members.GetValueOrDefault(u.Id), earned.GetValueOrDefault(u.Id, Zero), u.NoCommission))
                .OrderByDescending(r => r.Earned.OwedCents).ThenByDescending(r => r.Members).ThenBy(r => r.ProName).ToList();
            return Results.Ok(new AdminView(s.SubscriptionRatePct, s.ShopRatePct, rows));
        });

        admin.MapPut("/rates", async (RatesRequest r, HttpContext http, AppDbContext db, TimeProvider clock, CancellationToken ct) =>
        {
            if (r.SubscriptionRatePct is < 0 or > MaxRatePct || r.ShopRatePct is < 0 or > MaxRatePct) return Results.Problem($"Un taux va de 0 à {MaxRatePct:0} %.", statusCode: 400);
            var s = await db.ReferralSettings.FirstOrDefaultAsync(ct);
            if (s is null) db.ReferralSettings.Add(s = new ReferralSettings());
            var details = $"abonnement {Pct(s.SubscriptionRatePct)} → {Pct(r.SubscriptionRatePct)}, boutique {Pct(s.ShopRatePct)} → {Pct(r.ShopRatePct)}";
            (s.SubscriptionRatePct, s.ShopRatePct, s.UpdatedAt) = (Math.Round(r.SubscriptionRatePct, 2), Math.Round(r.ShopRatePct, 2), clock.GetUtcNow());
            await db.SaveChangesAsync(ct);
            await AdminEndpoints.AuditAsync(db, http, "referral.rates", "Ristournes", details);
            return Results.NoContent();
        });

        // A code can be stopped (no new members) without losing what it already brought.
        admin.MapPut("/{proUserId:guid}/active", async (Guid proUserId, ActiveRequest r, HttpContext http, AppDbContext db) =>
        {
            var c = await db.ProPromoCodes.FirstOrDefaultAsync(x => x.ProUserId == proUserId);
            if (c is null) return Results.NotFound();
            if (c.IsActive == r.IsActive) return Results.NoContent();
            c.IsActive = r.IsActive;
            await db.SaveChangesAsync();
            await AdminEndpoints.AuditAsync(db, http, r.IsActive ? "referral.code.on" : "referral.code.off", c.Code);
            return Results.NoContent();
        });

        // "Sans ristourne": nothing more is credited to this pro. What was earned before stays, to be paid or not by the team.
        admin.MapPut("/{proUserId:guid}/commission", async (Guid proUserId, CommissionRequest r, HttpContext http, AppDbContext db) =>
        {
            var u = await db.Users.FirstOrDefaultAsync(x => x.Id == proUserId && (db.ProPromoCodes.Any(c => c.ProUserId == x.Id) || db.UserRoles.Any(y => y.UserId == x.Id && db.Roles.Any(o => o.Id == y.RoleId && o.Name == Roles.Pro))));
            if (u is null) return Results.NotFound();
            if (u.NoCommission == r.NoCommission) return Results.NoContent();
            u.NoCommission = r.NoCommission;
            await db.SaveChangesAsync();
            await AdminEndpoints.AuditAsync(db, http, r.NoCommission ? "referral.commission.off" : "referral.commission.on", u.ProDisplayName ?? "Professionnel");
            return Results.NoContent();
        });

        // "I paid this pro": everything owed becomes paid, with a line in the journal.
        admin.MapPost("/{proUserId:guid}/paid", async (Guid proUserId, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var c = await db.ProPromoCodes.AsNoTracking().FirstOrDefaultAsync(x => x.ProUserId == proUserId);
            if (c is null) return Results.NotFound();
            // Exactly the lines that were added up: one that arrives meanwhile (a payment, a refund) stays for the next payout.
            var lines = await db.ReferralEarnings.AsNoTracking().Where(e => e.ProUserId == proUserId && e.PaidOutAt == null).Select(e => new { e.Id, e.CommissionCents }).ToListAsync();
            var (owed, ids) = (lines.Sum(l => l.CommissionCents), lines.Select(l => l.Id).ToList());
            if (owed <= 0) return Results.Problem("Rien à payer pour ce professionnel.", statusCode: 409);
            var now = clock.GetUtcNow();
            await db.ReferralEarnings.Where(e => ids.Contains(e.Id) && e.PaidOutAt == null).ExecuteUpdateAsync(s => s.SetProperty(e => e.PaidOutAt, now));
            await AdminEndpoints.AuditAsync(db, http, "referral.paid", c.Code, Money(owed));
            return Results.Ok(new { paidCents = owed });
        });
    }

    // ---------------- Invitation ----------------

    /// <summary>
    /// A member who accepts a pro's invitation came through that pro, as with their code (Yan, 29 December 2026). Set once: a member already
    /// referred keeps their pro. Not for a pro "sans ristourne", nor one whose code was stopped. Ending the link does not change it.
    /// </summary>
    internal static async Task AttachAsync(AppDbContext db, Guid userId, Guid proUserId, TimeProvider clock)
    {
        if (await db.Referrals.AnyAsync(r => r.UserId == userId) || await db.Users.AnyAsync(u => u.Id == proUserId && u.NoCommission)) return;
        var code = await CodeOfAsync(db, proUserId);
        if (!code.IsActive) return;
        var row = new Referral { UserId = userId, ProUserId = proUserId, Code = code.Code, ExistingSubscriptionId = await OngoingAsync(db, userId), CreatedAt = clock.GetUtcNow() };
        db.Referrals.Add(row);
        try { await db.SaveChangesAsync(); }
        catch (DbUpdateException ex) when (AlreadyReferred(ex))
        {
            // EF rolled this SaveChanges back to its savepoint. Keep the first attribution.
            db.Entry(row).State = EntityState.Detached;
            if (!await db.Referrals.AsNoTracking().AnyAsync(x => x.UserId == userId)) throw;
        }
    }

    private static bool AlreadyReferred(DbUpdateException ex) =>
        ex.InnerException is Npgsql.PostgresException
        {
            SqlState: Npgsql.PostgresErrorCodes.UniqueViolation,
            ConstraintName: "IX_Referrals_UserId"
        };

    /// <summary>The subscription this member has right now, if any (also paused, or with a payment that did not go through).</summary>
    private static async Task<string?> OngoingAsync(AppDbContext db, Guid userId) =>
        await db.Subscriptions.AsNoTracking().FirstOrDefaultAsync(s => s.UserId == userId) is { IsOngoing: true } sub ? sub.StripeSubscriptionId : null;

    /// <summary>What this pro can earn on with this member, already referred or about to accept an invitation. Null: nothing.</summary>
    internal static async Task<Earning?> EarningAsync(AppDbContext db, Guid userId, Guid proUserId)
    {
        if (await db.Users.AnyAsync(u => u.Id == proUserId && u.NoCommission)) return null;
        var referral = await db.Referrals.AsNoTracking().FirstOrDefaultAsync(r => r.UserId == userId);
        if (referral is null ? await db.ProPromoCodes.AnyAsync(c => c.ProUserId == proUserId && !c.IsActive) : referral.ProUserId != proUserId) return null;
        var s = await SettingsAsync(db, default);
        var ongoing = await OngoingAsync(db, userId);
        var had = ongoing is not null && (referral is null || referral.ExistingSubscriptionId == ongoing);
        var e = new Earning(s.SubscriptionRatePct > 0 && !had, s.ShopRatePct > 0);
        return e.Subscription || e.Shop ? e : null;
    }

    // ---------------- Commission, called by the Stripe webhook ----------------

    /// <summary>
    /// Credits the pro who referred this Stripe customer, once per payment. Nothing happens when the member has no
    /// referral, the rate is 0, or the payment was already counted.
    /// A negative amount is an invoice that gives a credit (moving to a shorter plan before the end of the period). That
    /// credit then pays the next invoices, which count in full: without a negative line, the same money would count twice.
    /// The subscription the member already had when they were referred earns nothing (Yan, 29 December 2026).
    /// </summary>
    public static async Task RecordAsync(AppDbContext db, string? customerId, ReferralKind kind, string sourceId, long baseCents, DateTimeOffset at, string? subscriptionId = null)
    {
        if (string.IsNullOrEmpty(customerId) || baseCents == 0) return;
        var account = await db.Subscriptions.AsNoTracking().Where(s => s.StripeCustomerId == customerId).Select(s => new { s.UserId, s.StripeSubscriptionId }).FirstOrDefaultAsync();
        if (account is null) return;
        var userId = account.UserId;
        var referral = await db.Referrals.AsNoTracking().FirstOrDefaultAsync(r => r.UserId == userId);
        if (referral is null) return;
        if (kind == ReferralKind.Subscription && referral.ExistingSubscriptionId is { } had && had == (subscriptionId ?? account.StripeSubscriptionId)) return;
        // "Sans ristourne": no new commission. A credit still takes back what was given before.
        if (baseCents > 0 && await db.Users.AnyAsync(u => u.Id == referral.ProUserId && u.NoCommission)) return;
        var s = await SettingsAsync(db, default);
        var rate = kind == ReferralKind.Shop ? s.ShopRatePct : s.SubscriptionRatePct;
        long? floor = null;
        if (baseCents < 0)
        {
            // Taken back at the rate it was given, and never more than this member brought.
            var given = db.ReferralEarnings.AsNoTracking().Where(e => e.UserId == userId && e.ProUserId == referral.ProUserId && e.Kind == kind);
            rate = await given.Where(e => e.CommissionCents > 0).OrderByDescending(e => e.At).Select(e => e.RatePct).FirstOrDefaultAsync();
            floor = -Math.Max(0, await given.SumAsync(e => e.CommissionCents));
        }
        if (rate <= 0 || floor == 0) return;
        if (await db.ReferralEarnings.AnyAsync(e => e.SourceId == sourceId)) return;
        var commission = (long)Math.Round(baseCents * rate / 100m, MidpointRounding.AwayFromZero);
        db.ReferralEarnings.Add(new ReferralEarning
        {
            ProUserId = referral.ProUserId, UserId = userId, Kind = kind, SourceId = sourceId, BaseCents = baseCents, RatePct = rate,
            CommissionCents = floor is { } f ? Math.Max(f, commission) : commission, At = at,
        });
        try { await db.SaveChangesAsync(); }
        // The same event delivered twice at once: counted once. Only that: a lost connection must not pass for "already counted", Stripe sends its notice again.
        catch (DbUpdateException x) when (x.InnerException is Npgsql.PostgresException { SqlState: Npgsql.PostgresErrorCodes.UniqueViolation, ConstraintName: "IX_ReferralEarnings_SourceId" }) { db.ChangeTracker.Clear(); }
    }

    /// <summary>
    /// Brings the commission of a payment in line with what is left of it after refunds, in proportion (taxes and shipping
    /// are refunded in the same proportion as the rest). Reads the total refunded from Stripe and adds only the
    /// difference, so it can run any number of times, in any order: the webhook repeats, a refund in several parts, a refund
    /// that fails afterwards (the commission comes back).
    /// </summary>
    public static async Task SyncRefundAsync(AppDbContext db, IBillingGateway billing, string paymentId, TimeProvider clock, CancellationToken ct = default)
    {
        if (await billing.SourceOfPaymentAsync(paymentId, ct) is not { } source) return;
        // The connection retries on its own: the whole block must be able to run again.
        await db.Database.CreateExecutionStrategy().ExecuteAsync(() => ReverseAsync(db, billing, paymentId, source, clock, ct));
    }

    private static async Task ReverseAsync(AppDbContext db, IBillingGateway billing, string paymentId, string source, TimeProvider clock, CancellationToken ct)
    {
        db.ChangeTracker.Clear();
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        // The original line is locked: two notices about the same payment go one after the other, each with a fresh amount.
        var line = await db.ReferralEarnings.FromSql($"SELECT * FROM \"ReferralEarnings\" WHERE \"SourceId\" = {source} FOR UPDATE").AsNoTracking().SingleOrDefaultAsync(ct);
        if (line is null) return; // no commission on this payment
        var p = await billing.PaymentAsync(paymentId, ct);
        if (p.AmountCents <= 0) return;
        long Part(long cents) => (long)Math.Round((decimal)cents * p.RefundedCents / p.AmountCents, MidpointRounding.AwayFromZero);
        var done = await db.ReferralEarnings.AsNoTracking().Where(e => e.ReversesId == line.Id).GroupBy(e => 1)
            .Select(g => new { Commission = g.Sum(e => e.CommissionCents), Base = g.Sum(e => e.BaseCents) }).FirstOrDefaultAsync(ct);
        var commission = -Part(line.CommissionCents) - (done?.Commission ?? 0);
        if (commission == 0) return;
        var id = Guid.NewGuid();
        db.ReferralEarnings.Add(new ReferralEarning
        {
            Id = id, ReversesId = line.Id, SourceId = $"refund:{id:N}", ProUserId = line.ProUserId, UserId = line.UserId, Kind = line.Kind,
            BaseCents = -Part(line.BaseCents) - (done?.Base ?? 0), RatePct = line.RatePct, CommissionCents = commission, At = clock.GetUtcNow(),
        });
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
    }

    // ---------------- Helpers ----------------

    private static readonly Totals Zero = new(0, 0, 0, 0);
    private static string Money(long cents) => (cents / 100m).ToString("C2", CultureInfo.GetCultureInfo("fr-CA"));
    private static string Pct(decimal p) => $"{p:0.##} %";

    private static async Task<ReferralSettings> SettingsAsync(AppDbContext db, CancellationToken ct) =>
        await db.ReferralSettings.AsNoTracking().FirstOrDefaultAsync(ct) ?? new ReferralSettings();

    private static async Task<Dictionary<Guid, Totals>> TotalsAsync(AppDbContext db, Guid? proUserId, CancellationToken ct)
    {
        var q = db.ReferralEarnings.AsNoTracking();
        if (proUserId is { } id) q = q.Where(e => e.ProUserId == id);
        var rows = await q.GroupBy(e => new { e.ProUserId, e.Kind, Paid = e.PaidOutAt != null, Refund = e.ReversesId != null }).Select(g => new { g.Key.ProUserId, g.Key.Kind, g.Key.Paid, g.Key.Refund, Cents = g.Sum(e => e.CommissionCents) }).ToListAsync(ct);
        return rows.GroupBy(r => r.ProUserId).ToDictionary(g => g.Key, g => new Totals(
            g.Where(r => r.Kind == ReferralKind.Subscription).Sum(r => r.Cents), g.Where(r => r.Kind == ReferralKind.Shop).Sum(r => r.Cents),
            g.Where(r => !r.Paid).Sum(r => r.Cents), g.Where(r => r.Paid).Sum(r => r.Cents), -g.Where(r => r.Refund).Sum(r => r.Cents)));
    }

    private static async Task<ProPromo> ProViewAsync(AppDbContext db, IConfiguration config, ProPromoCode code)
    {
        var s = await SettingsAsync(db, default);
        var members = await db.Referrals.CountAsync(r => r.ProUserId == code.ProUserId);
        var earned = (await TotalsAsync(db, code.ProUserId, default)).GetValueOrDefault(code.ProUserId, Zero);
        return new ProPromo(code.Code, $"{IdentityEmailSender.WebUrl(config)}/inscription?code={code.Code}", code.IsActive, members, earned, s.SubscriptionRatePct, s.ShopRatePct,
            await db.Users.AnyAsync(u => u.Id == code.ProUserId && u.NoCommission));
    }

    /// <summary>The pro's code, created from their name the first time it is needed.</summary>
    private static async Task<ProPromoCode> CodeOfAsync(AppDbContext db, Guid proUserId)
    {
        if (await db.ProPromoCodes.FirstOrDefaultAsync(c => c.ProUserId == proUserId) is { } known) return known;
        var name = await db.Users.Where(u => u.Id == proUserId).Select(u => u.ProDisplayName).FirstOrDefaultAsync();
        var code = new ProPromoCode { ProUserId = proUserId, Code = await FreeCodeAsync(db, name) };
        db.ProPromoCodes.Add(code);
        await db.SaveChangesAsync();
        return code;
    }

    private static Task<ProPromoCode?> FindActiveAsync(AppDbContext db, string? code) =>
        Normalize(code) is { } c ? db.ProPromoCodes.AsNoTracking().FirstOrDefaultAsync(x => x.Code == c && x.IsActive) : Task.FromResult<ProPromoCode?>(null);

    /// <summary>Upper case, accents removed; null unless 4 to 20 letters or digits.</summary>
    public static string? Normalize(string? code)
    {
        var c = Strip(code ?? "").ToUpperInvariant();
        return c.Length is >= 4 and <= 20 && c.All(char.IsAsciiLetterOrDigit) ? c : null;
    }

    private static string Strip(string s) =>
        new(s.Trim().Normalize(NormalizationForm.FormD).Where(ch => CharUnicodeInfo.GetUnicodeCategory(ch) != UnicodeCategory.NonSpacingMark).ToArray());

    /// <summary>A free code from the pro's name: "Julie Tremblay" gives JULIE, then JULIE2, JULIE3…</summary>
    private static async Task<string> FreeCodeAsync(AppDbContext db, string? name)
    {
        var first = Strip(name ?? "").Split(' ', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault() ?? "";
        var stem = new string(first.ToUpperInvariant().Where(char.IsAsciiLetterOrDigit).Take(12).ToArray());
        if (stem.Length < 4) stem = (stem + "PRO")[..Math.Min(stem.Length + 3, 12)].PadRight(4, 'X');
        for (var i = 1; i < 500; i++)
        {
            var candidate = i == 1 ? stem : $"{stem}{i}";
            if (!await db.ProPromoCodes.AnyAsync(c => c.Code == candidate)) return candidate;
        }
        return $"PRO{Guid.NewGuid():N}"[..12].ToUpperInvariant();
    }
}
