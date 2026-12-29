using IamNutrition.Api.Data;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace IamNutrition.Api.Billing;

/// <summary>
/// One thing at a time for a member's subscription, on every instance of the API: opening a payment page, following a notice from
/// Stripe, cancelling, deleting the account. Without it, two requests can each check "nothing is running" before either acts.
/// The lock is in Postgres, on a connection of its own: it is released when the work ends, even if the server stops halfway.
/// </summary>
public sealed class MemberLock : IAsyncDisposable
{
    /// <summary>Longer than a few calls to Stripe, shorter than a browser gives up.</summary>
    public static readonly TimeSpan Patience = TimeSpan.FromSeconds(20);

    private readonly NpgsqlConnection _connection;
    private MemberLock(NpgsqlConnection connection) => _connection = connection;

    /// <summary>Waits for its turn. Null when the wait was too long: nothing was done, the caller asks to try again.</summary>
    public static async Task<MemberLock?> TakeAsync(AppDbContext db, Guid userId, CancellationToken ct = default)
    {
        var connection = new NpgsqlConnection(db.Database.GetConnectionString());
        try
        {
            await connection.OpenAsync(ct);
            // Held by the transaction: closing the connection, for any reason, gives the turn to the next one.
            await connection.BeginTransactionAsync(ct);
            await using var take = new NpgsqlCommand($"set local lock_timeout = {(int)Patience.TotalMilliseconds}; select pg_advisory_xact_lock(hashtextextended('billing:{userId:N}', 0))", connection);
            await take.ExecuteNonQueryAsync(ct);
            return new MemberLock(connection);
        }
        catch (PostgresException e) when (e.SqlState == PostgresErrorCodes.LockNotAvailable) { await connection.DisposeAsync(); return null; }
        catch { await connection.DisposeAsync(); throw; }
    }

    /// <summary>Runs a request in the member's turn; 503 when the wait was too long.</summary>
    public static async Task<IResult> RunAsync(AppDbContext db, Guid userId, Func<Task<IResult>> work, CancellationToken ct = default)
    {
        await using var turn = await TakeAsync(db, userId, ct);
        return turn is null ? Results.Problem("Une autre opération est en cours sur cet abonnement. Réessaie dans un instant.", statusCode: 503) : await work();
    }

    public ValueTask DisposeAsync() => _connection.DisposeAsync();
}
