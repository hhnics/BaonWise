using BaonWise.Data;
using BaonWise.Models.Auth;
using BaonWise.Services.Auth;
using BaonWise.Services.Security;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using NUnit.Framework;

namespace BaonWise.Tests;

public class AuthServiceTests
{
    [Test]
    public async Task Register_DuplicateEmail_IsRejected()
    {
        await using var db = await CreateDb();
        var auth = new AuthService(db, new Pbkdf2PasswordHasher());
        var first = ValidRegister("ana@student.edu");
        var second = ValidRegister("ana@student.edu");

        var created = await auth.RegisterAsync(first);
        var duplicate = await auth.RegisterAsync(second);

        Assert.That(created.Succeeded, Is.True);
        Assert.That(created.Value!.WeeklyAllowance, Is.EqualTo(0m));
        Assert.That(created.Value.MonthlyBudgetLimit, Is.EqualTo(0m));
        Assert.That(created.Value.SchoolDays, Is.Empty);
        Assert.That(duplicate.Succeeded, Is.False);
        Assert.That(duplicate.Errors["email"], Does.Contain("already exists"));
    }

    [Test]
    public async Task Register_PasswordWithoutANumber_IsRejected()
    {
        await using var db = await CreateDb();
        var auth = new AuthService(db, new Pbkdf2PasswordHasher());
        var request = ValidRegister("ana@student.edu");
        request.Password = "longpassword";
        request.ConfirmPassword = "longpassword";

        var result = await auth.RegisterAsync(request);

        Assert.That(result.Succeeded, Is.False);
        Assert.That(result.Errors["password"], Does.Contain("number"));
    }

    [Test]
    public async Task ResetPassword_UsedToken_CannotBeReused()
    {
        await using var db = await CreateDb();
        var auth = new AuthService(db, new Pbkdf2PasswordHasher());
        await auth.RegisterAsync(ValidRegister("ana@student.edu"));
        var token = await auth.CreatePasswordResetTokenAsync("ana@student.edu");

        var first = await auth.ResetPasswordAsync("ana@student.edu", token!, "newpass12");
        var second = await auth.ResetPasswordAsync("ana@student.edu", token!, "otherpass12");

        Assert.That(first.Succeeded, Is.True);
        Assert.That(second.Succeeded, Is.False);
        Assert.That(second.Errors[ServiceResult<BaonWise.Models.Entities.User>.FormKey], Does.Contain("expired"));
    }

    [Test]
    public async Task UpdateProfile_SavesNameEmailMobileAndAccountType()
    {
        await using var db = await CreateDb();
        var auth = new AuthService(db, new Pbkdf2PasswordHasher());
        var created = await auth.RegisterAsync(ValidRegister("ana@student.edu"));
        var other = await auth.RegisterAsync(ValidRegister("taken@student.edu"));

        var updated = await auth.UpdateProfileAsync(created.Value!.Id, new UpdateProfileRequest
        {
            PreferredName = "Mia",
            FullName = "Mia Reyes",
            Email = "mia.reyes@student.edu",
            MobileNumber = "09171234567",
            AccountType = "Employed",
            Occupation = "Analyst",
            IncomeSource = "Salary",
            IncomeFrequency = "monthly",
            CurrencyCode = "PHP",
            WeeklyAllowance = 2000,
            MonthlyBudgetLimit = 8000,
            SchoolDays = new List<int> { 1, 2, 3, 4, 5 }
        });
        var duplicateEmail = await auth.UpdateProfileAsync(other.Value!.Id, new UpdateProfileRequest
        {
            PreferredName = "Ana",
            FullName = "Ana Cruz",
            Email = "mia.reyes@student.edu",
            AccountType = "Student",
            IncomeFrequency = "weekly",
            CurrencyCode = "PHP"
        });

        Assert.That(updated.Succeeded, Is.True);
        Assert.That(updated.Value!.Email, Is.EqualTo("mia.reyes@student.edu"));
        Assert.That(updated.Value.FullName, Is.EqualTo("Mia Reyes"));
        Assert.That(updated.Value.MobileNumber, Is.EqualTo("09171234567"));
        Assert.That(updated.Value.AccountType, Is.EqualTo("Employed"));
        Assert.That(updated.Value.Occupation, Is.EqualTo("Analyst"));
        Assert.That(duplicateEmail.Succeeded, Is.False);
        Assert.That(duplicateEmail.Errors["email"], Does.Contain("already exists"));
    }

    private static RegisterRequest ValidRegister(string email) => new()
    {
        FirstName = "Ana",
        LastName = "Cruz",
        Email = email,
        Password = "baonwise1",
        ConfirmPassword = "baonwise1"
    };

    private static async Task<ApplicationDbContext> CreateDb()
    {
        var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<ApplicationDbContext>().UseSqlite(connection).Options;
        var db = new ApplicationDbContext(options);
        await db.Database.EnsureCreatedAsync();
        return db;
    }
}
