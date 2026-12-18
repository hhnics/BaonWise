using BaonWise.Data;
using BaonWise.Models.Entities;
using BaonWise.Models.ViewModels;
using BaonWise.Services.Finance;
using BaonWise.Services.Notifications;
using BaonWise.Services.Security;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using NUnit.Framework;

namespace BaonWise.Tests;

public class TransactionCrudTests
{
    [Test]
    public async Task AddUpdateDelete_PersistsExpenseForThatUser()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<ApplicationDbContext>().UseSqlite(connection).Options;
        await using var db = new ApplicationDbContext(options);
        await db.Database.EnsureCreatedAsync();

        var user = new User("ana.cruz@student.edu", "hash", "Ana", "Cruz");
        db.Users.Add(user);
        await db.SaveChangesAsync();
        var service = new EfFinanceService(db, new BudgetMonitor(db, new NullNotificationDispatcher()));

        var created = await service.AddTransactionAsync(user.Id, new AddTransactionInputModel
        {
            Type = "expense",
            Description = "Campus lunch",
            Amount = 85m,
            Category = "Food",
            Date = new DateTime(2026, 12, 18)
        });

        var updated = await service.UpdateTransactionAsync(user.Id, Guid.Parse(created.Id), new AddTransactionInputModel
        {
            Type = "expense",
            Description = "Campus lunch",
            Amount = 90m,
            Category = "Food",
            Date = new DateTime(2026, 12, 18)
        });
        var deleted = await service.DeleteTransactionAsync(user.Id, Guid.Parse(created.Id));

        Assert.That(updated, Is.Not.Null);
        Assert.That(updated!.Amount, Is.EqualTo(90m));
        Assert.That(deleted, Is.True);
        Assert.That(await db.Transactions.CountAsync(), Is.EqualTo(0));
    }

    [Test]
    public void Hasher_StoresHash_AndRejectsWrongPassword()
    {
        var hasher = new Pbkdf2PasswordHasher();

        var hash = hasher.Hash("baonwise1");

        Assert.That(hasher.Verify("baonwise1", hash), Is.True);
        Assert.That(hasher.Verify("other-password", hash), Is.False);
        Assert.That(hash, Does.Not.Contain("baonwise1"));
    }

    [Test]
    public async Task Delete_OtherUsersTransaction_LeavesItInPlace()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<ApplicationDbContext>().UseSqlite(connection).Options;
        await using var db = new ApplicationDbContext(options);
        await db.Database.EnsureCreatedAsync();

        var owner = new User("owner@student.edu", "hash", "Owner", "Cruz");
        var stranger = new User("stranger@student.edu", "hash", "Stranger", "Reyes");
        db.Users.AddRange(owner, stranger);
        await db.SaveChangesAsync();
        var service = new EfFinanceService(db, new BudgetMonitor(db, new NullNotificationDispatcher()));
        var created = await service.AddTransactionAsync(owner.Id, new AddTransactionInputModel
        {
            Type = "income",
            Description = "Allowance",
            Amount = 500m,
            Category = "Allowance",
            Date = new DateTime(2026, 12, 18)
        });

        var deleted = await service.DeleteTransactionAsync(stranger.Id, Guid.Parse(created.Id));

        Assert.That(deleted, Is.False);
        Assert.That(await db.Transactions.CountAsync(t => t.UserId == owner.Id), Is.EqualTo(1));
    }
}
