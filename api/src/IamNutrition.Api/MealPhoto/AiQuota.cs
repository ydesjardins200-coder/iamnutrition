using IamNutrition.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.MealPhoto;

/// <summary>What a daily limit counts. Meal photos and nutrition labels share one.</summary>
public enum AiUse { Photo, Sentence, RecipeIdea }

/// <summary>
/// The daily limits of the AI features. A unit is taken before the provider is called and given back if the provider did not
/// answer: counting afterwards let any number of requests sent together each see the last unit as free.
/// </summary>
public static class AiQuota
{
    /// <summary>A unit taken: its line, and what is left after it.</summary>
    public sealed record Unit(Guid Id, AiUse Use, int Remaining);

    public static async Task<int> RemainingAsync(AppDbContext db, Guid profileId, AiUse use, int limit, TimeProvider clock, CancellationToken ct = default)
    {
        var since = clock.GetUtcNow().AddDays(-1);
        var used = use == AiUse.RecipeIdea
            ? await db.RecipeIdeaUsages.CountAsync(x => x.ProfileId == profileId && x.CreatedAt >= since, ct)
            : await db.MealPhotoUsages.CountAsync(x => x.ProfileId == profileId && x.FromText == (use == AiUse.Sentence) && x.CreatedAt >= since, ct);
        return Math.Max(0, limit - used);
    }

    /// <summary>Takes one unit; null when none is left. One member's requests count and write one after the other; the lock is gone before the provider is called.</summary>
    public static Task<Unit?> TakeAsync(AppDbContext db, Guid profileId, AiUse use, int limit, TimeProvider clock, CancellationToken ct)
    {
        var id = Guid.NewGuid();
        // The connection retries on its own: the whole block must be able to run again.
        return db.Database.CreateExecutionStrategy().ExecuteAsync<Unit?>(async () =>
        {
            db.ChangeTracker.Clear();
            await using var tx = await db.Database.BeginTransactionAsync(ct);
            await db.Database.ExecuteSqlAsync($"select pg_advisory_xact_lock(hashtextextended({$"ai:{profileId:N}"}, 0))", ct);
            var left = await RemainingAsync(db, profileId, use, limit, clock, ct);
            // Run again after a commit whose answer was lost: the unit is already ours.
            var mine = use == AiUse.RecipeIdea ? await db.RecipeIdeaUsages.AnyAsync(x => x.Id == id, ct) : await db.MealPhotoUsages.AnyAsync(x => x.Id == id, ct);
            if (mine) return new Unit(id, use, left);
            if (left <= 0) return null;
            if (use == AiUse.RecipeIdea) db.RecipeIdeaUsages.Add(new RecipeIdeaUsage { Id = id, ProfileId = profileId, CreatedAt = clock.GetUtcNow() });
            else db.MealPhotoUsages.Add(new MealPhotoUsage { Id = id, ProfileId = profileId, CreatedAt = clock.GetUtcNow(), FromText = use == AiUse.Sentence });
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            return new Unit(id, use, left - 1);
        });
    }

    /// <summary>
    /// The provider did not answer: the unit is given back. Not when the member left before the answer (<paramref name="request"/>
    /// cancelled): the provider had received the request, and closing the page must not make the next one free.
    /// </summary>
    public static async Task GiveBackAsync(AppDbContext db, Unit unit, CancellationToken request)
    {
        if (request.IsCancellationRequested) return;
        if (unit.Use == AiUse.RecipeIdea) await db.RecipeIdeaUsages.Where(x => x.Id == unit.Id).ExecuteDeleteAsync(CancellationToken.None);
        else await db.MealPhotoUsages.Where(x => x.Id == unit.Id).ExecuteDeleteAsync(CancellationToken.None);
    }

    /// <summary>How many foods the analysis found (part of the member's data export).</summary>
    public static Task FoundAsync(AppDbContext db, Unit unit, int items) =>
        db.MealPhotoUsages.Where(x => x.Id == unit.Id).ExecuteUpdateAsync(x => x.SetProperty(u => u.Items, items), CancellationToken.None);
}
