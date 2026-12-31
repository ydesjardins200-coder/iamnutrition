using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace IamNutrition.Api.Data;

/// <summary>The same thing asked twice at the same moment: a double tap, two devices, a request sent again by the offline queue.</summary>
public static class Simultaneous
{
    /// <summary>
    /// For "look for the row, add it if it is not there" on a row the database keeps unique. The one that arrives second is refused
    /// by the database: it starts over, finds the row, and ends as if it had come just after. <paramref name="work"/> reads everything it changes.
    /// </summary>
    public static async Task<T> AgainIfTakenAsync<T>(AppDbContext db, Func<Task<T>> work)
    {
        try { return await work(); }
        catch (DbUpdateException e) when (e.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            db.ChangeTracker.Clear();
            return await work();
        }
    }
}
