using IamNutrition.Api.Data;
using IamNutrition.Api.Endpoints;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace IamNutrition.Tests;

public sealed class AccountDeletionTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Failed_delete_keeps_every_row_then_a_fresh_attempt_can_commit(bool throwOnSave)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<AppUser>>();
        var email = $"atomic{Guid.NewGuid():N}@test.local";
        var user = new AppUser { UserName = email, Email = email, IsTester = true };
        Assert.True((await users.CreateAsync(user)).Succeeded);
        var client = new Profile { ProUserId = user.Id, FirstName = "Test", BirthDate = new DateOnly(1990, 1, 1) };
        var request = new ProAccessRequest { Email = email, ConsentAt = DateTimeOffset.UtcNow };
        var sale = new CommerceEvent { Key = email, UserId = user.Id, AmountCents = 1200, Name = CommerceEvent.ShopPurchase };
        db.AddRange(client, request, sale);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
        var original = await db.Users.SingleAsync(u => u.Id == user.Id);

        if (throwOnSave)
        {
            void Fail(object? sender, SavingChangesEventArgs args)
            {
                if (db.Entry(original).State == EntityState.Deleted) throw new InvalidOperationException("test failure");
            }
            db.SavingChanges += Fail;
            try
            {
                var error = await Assert.ThrowsAsync<InvalidOperationException>(() => AccountEndpoints.DeleteUserAsync(db, users, original));
                Assert.Equal("test failure", error.Message);
            }
            finally { db.SavingChanges -= Fail; }
        }
        else
        {
            // Another operation changed the row since Identity loaded it.
            await db.Users.Where(u => u.Id == user.Id).ExecuteUpdateAsync(s => s.SetProperty(u => u.ConcurrencyStamp, "changed"));
            Assert.False(await AccountEndpoints.DeleteUserAsync(db, users, original));
        }

        Assert.Null(db.Database.CurrentTransaction);
        Assert.False(db.ChangeTracker.HasChanges());
        Assert.True(await db.Profiles.AnyAsync(x => x.Id == client.Id));
        Assert.True(await db.ProAccessRequests.AnyAsync(x => x.Id == request.Id));
        var kept = await db.CommerceEvents.AsNoTracking().SingleAsync(x => x.Id == sale.Id);
        Assert.False(kept.Internal);
        Assert.Equal(user.Id, kept.UserId);
        Assert.Equal(1200L, kept.AmountCents);

        var fresh = await db.Users.SingleAsync(u => u.Id == user.Id);
        Assert.True(await AccountEndpoints.DeleteUserAsync(db, users, fresh));
        Assert.False(await db.Users.AnyAsync(x => x.Id == user.Id));
        Assert.False(await db.Profiles.AnyAsync(x => x.Id == client.Id));
        Assert.False(await db.ProAccessRequests.AnyAsync(x => x.Id == request.Id));
        var retained = await db.CommerceEvents.AsNoTracking().SingleAsync(x => x.Id == sale.Id);
        Assert.True(retained.Internal);
        Assert.Null(retained.UserId);
        Assert.Equal(1200L, retained.AmountCents);
    }
}
