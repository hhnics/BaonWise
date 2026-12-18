using System.Net.Mail;
using System.Security.Cryptography;
using System.Text;
using BaonWise.Data;
using BaonWise.Models.Auth;
using BaonWise.Models.Entities;
using BaonWise.Services.Security;
using Microsoft.EntityFrameworkCore;

namespace BaonWise.Services.Auth;

public class AuthService : IAuthService
{
    private const int MinPasswordLength = 8;
    private const int MaxPasswordLength = 128;
    private const string InvalidCredentials = "Invalid email or password.";

    private static readonly string[] AccountTypes =
        { "Student", "Working Student", "Employed", "Freelancer / Self-employed", "Business Owner", "Other", "Prefer not to say" };
    private static readonly string[] Frequencies = { "daily", "weekly", "biweekly", "monthly", "irregular" };
    private static readonly string[] Currencies = { "PHP", "USD", "EUR", "GBP", "JPY", "CAD", "AUD" };

    private readonly ApplicationDbContext _db;
    private readonly IPasswordHasher _hasher;

    public AuthService(ApplicationDbContext db, IPasswordHasher hasher)
    {
        _db = db;
        _hasher = hasher;
    }

    // ---------------- Register ----------------
    public async Task<ServiceResult<User>> RegisterAsync(RegisterRequest request)
    {
        var errors = new Dictionary<string, string>();

        var firstName = (request.FirstName ?? string.Empty).Trim();
        var lastName = (request.LastName ?? string.Empty).Trim();
        if (firstName.Length == 0) errors["firstName"] = "First name is required.";
        else if (firstName.Length > 50) errors["firstName"] = "First name must be 50 characters or fewer.";
        if (lastName.Length == 0) errors["lastName"] = "Last name is required.";
        else if (lastName.Length > 50) errors["lastName"] = "Last name must be 50 characters or fewer.";

        var emailError = ValidateEmail(request.Email, out var email);
        if (emailError != null) errors["email"] = emailError;

        var passwordError = ValidatePassword(request.Password);
        if (passwordError != null) errors["password"] = passwordError;
        else if (request.Password != request.ConfirmPassword) errors["confirmPassword"] = "Passwords do not match.";

        if (errors.Count > 0) return ServiceResult<User>.Fail(errors);

        if (await _db.Users.AnyAsync(u => u.Email == email))
            return ServiceResult<User>.Fail("email", "An account with this email already exists.");

        var user = new User(email, _hasher.Hash(request.Password), firstName, lastName);
        _db.Users.Add(user);

        try
        {
            await _db.SaveChangesAsync();
        }
        catch (DbUpdateException)
        {
            // Two people registering the same email at the same moment: the unique index catches it.
            return ServiceResult<User>.Fail("email", "An account with this email already exists.");
        }

        return ServiceResult<User>.Ok(user);
    }

    // ---------------- Login ----------------
    public async Task<ServiceResult<User>> LoginAsync(LoginRequest request)
    {
        var errors = new Dictionary<string, string>();
        var emailError = ValidateEmail(request.Email, out var email);
        if (emailError != null) errors["email"] = emailError;
        if (string.IsNullOrEmpty(request.Password)) errors["password"] = "Password is required.";
        if (errors.Count > 0) return ServiceResult<User>.Fail(errors);

        var user = await _db.Users.FirstOrDefaultAsync(u => u.Email == email);
        var now = DateTime.UtcNow;

        if (user == null)
        {
            _hasher.Hash(request.Password); // burn the same CPU time so response timing does not reveal which emails exist
            return ServiceResult<User>.Fail(ServiceResult<User>.FormKey, InvalidCredentials);
        }

        if (user.IsLockedOut(now))
        {
            var minutes = Math.Max(1, (int)Math.Ceiling((user.LockoutEndUtc!.Value - now).TotalMinutes));
            return ServiceResult<User>.Fail(ServiceResult<User>.FormKey,
                $"Too many failed attempts. Try again in {minutes} minute(s).");
        }

        if (!_hasher.Verify(request.Password, user.PasswordHash))
        {
            user.RecordFailedLogin(now);
            await _db.SaveChangesAsync();
            return ServiceResult<User>.Fail(ServiceResult<User>.FormKey, InvalidCredentials);
        }

        user.RecordSuccessfulLogin(now);
        await _db.SaveChangesAsync();
        return ServiceResult<User>.Ok(user);
    }

    // ---------------- Profile / onboarding ----------------
    public async Task<ServiceResult<User>> UpdateProfileAsync(Guid userId, UpdateProfileRequest r)
    {
        var errors = new Dictionary<string, string>();

        var name = (r.PreferredName ?? string.Empty).Trim();
        if (name.Length == 0) errors["preferredName"] = "Preferred name is required.";
        else if (name.Length > 40) errors["preferredName"] = "Preferred name must be 40 characters or fewer.";

        var fullName = (r.FullName ?? string.Empty).Trim();
        if (fullName.Length > 80) errors["fullName"] = "Full name must be 80 characters or fewer.";

        var emailError = ValidateEmail(string.IsNullOrWhiteSpace(r.Email) ? null : r.Email, out var email);
        if (string.IsNullOrWhiteSpace(r.Email)) email = string.Empty;
        else if (emailError != null) errors["email"] = emailError;

        if (!AccountTypes.Contains(r.AccountType)) errors[ServiceResult<User>.FormKey] = "Invalid account type.";
        if (!Frequencies.Contains(r.IncomeFrequency)) errors[ServiceResult<User>.FormKey] = "Invalid income frequency.";
        if (!Currencies.Contains(r.CurrencyCode)) errors[ServiceResult<User>.FormKey] = "Unsupported currency.";
        if (r.WeeklyAllowance < 0 || r.WeeklyAllowance > 10_000_000) errors["weeklyAllowance"] = "Enter a valid amount.";
        if (r.MonthlyBudgetLimit < 0 || r.MonthlyBudgetLimit > 100_000_000) errors["monthlyBudgetLimit"] = "Enter a valid amount.";

        if (errors.Count > 0) return ServiceResult<User>.Fail(errors);

        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == userId);
        if (user == null) return ServiceResult<User>.Fail(ServiceResult<User>.FormKey, "Account not found.");

        if (email.Length > 0 && !string.Equals(user.Email, email, StringComparison.OrdinalIgnoreCase) &&
            await _db.Users.AnyAsync(u => u.Email == email && u.Id != user.Id))
            return ServiceResult<User>.Fail("email", "An account with this email already exists.");

        var lastName = ResolveLastName(user.LastName, name, fullName);
        if (lastName.Length > 50) return ServiceResult<User>.Fail("fullName", "Full name must be 80 characters or fewer.");

        if (email.Length > 0) user.ChangeEmail(email);
        user.SetMobileNumber(r.MobileNumber);
        user.UpdateProfile(name, lastName, r.AccountType, r.School ?? "", r.Course ?? "", r.YearLevel ?? "",
            r.Occupation ?? "", r.IncomeSource ?? "", r.IncomeFrequency, r.CurrencyCode,
            r.WeeklyAllowance, r.MonthlyBudgetLimit, r.SchoolDays ?? new List<int>());

        await _db.SaveChangesAsync();
        return ServiceResult<User>.Ok(user);
    }

    public async Task<ServiceResult<User>> DeleteAccountAsync(Guid userId)
    {
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == userId);
        if (user == null) return ServiceResult<User>.Fail(ServiceResult<User>.FormKey, "Account not found.");
        _db.Users.Remove(user);
        await _db.SaveChangesAsync();
        return ServiceResult<User>.Ok(user);
    }

    public async Task<string?> CreatePasswordResetTokenAsync(string email)
    {
        var normalized = (email ?? string.Empty).Trim().ToLowerInvariant();
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Email == normalized);
        if (user == null) return null;

        var token = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32))
            .TrimEnd('=')
            .Replace('+', '-')
            .Replace('/', '_');
        user.SetPasswordResetToken(HashToken(token), DateTime.UtcNow.AddMinutes(30));
        await _db.SaveChangesAsync();
        return token;
    }

    public async Task<ServiceResult<User>> ResetPasswordAsync(string email, string token, string newPassword)
    {
        var passwordError = ValidatePassword(newPassword);
        if (passwordError != null)
            return ServiceResult<User>.Fail("password", passwordError);

        var normalized = (email ?? string.Empty).Trim().ToLowerInvariant();
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Email == normalized);
        if (user == null || !user.PasswordResetTokenMatches(HashToken(token), DateTime.UtcNow))
            return ServiceResult<User>.Fail(ServiceResult<User>.FormKey, "This reset link is invalid or has expired.");

        user.ChangePasswordHash(_hasher.Hash(newPassword));
        user.ClearPasswordResetToken();
        await _db.SaveChangesAsync();
        return ServiceResult<User>.Ok(user);
    }

    public async Task<ServiceResult<User>> SignInWithGoogleAsync(string subject, string email, string firstName, string lastName)
    {
        var emailError = ValidateEmail(email, out var normalized);
        if (emailError != null || string.IsNullOrWhiteSpace(subject))
            return ServiceResult<User>.Fail(ServiceResult<User>.FormKey, "Google did not share a usable email address.");

        var given = string.IsNullOrWhiteSpace(firstName) ? "Student" : firstName.Trim();
        var family = string.IsNullOrWhiteSpace(lastName) ? "User" : lastName.Trim();
        if (given.Length > 50) given = given[..50];
        if (family.Length > 50) family = family[..50];

        var linked = await _db.Users.FirstOrDefaultAsync(u => u.ExternalProvider == "Google" && u.ExternalSubject == subject);
        if (linked != null)
        {
            linked.RecordSuccessfulLogin(DateTime.UtcNow);
            await _db.SaveChangesAsync();
            return ServiceResult<User>.Ok(linked);
        }

        var byEmail = await _db.Users.FirstOrDefaultAsync(u => u.Email == normalized);
        if (byEmail != null)
        {
            if (!string.IsNullOrEmpty(byEmail.ExternalSubject) && byEmail.ExternalSubject != subject)
                return ServiceResult<User>.Fail(ServiceResult<User>.FormKey, "That email is already linked to a different Google account.");

            byEmail.LinkExternalLogin("Google", subject);
            byEmail.RecordSuccessfulLogin(DateTime.UtcNow);
            await _db.SaveChangesAsync();
            return ServiceResult<User>.Ok(byEmail);
        }

        var randomPassword = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));
        var user = new User(normalized, _hasher.Hash(randomPassword), given, family);
        user.LinkExternalLogin("Google", subject);
        user.RecordSuccessfulLogin(DateTime.UtcNow);
        _db.Users.Add(user);
        try
        {
            await _db.SaveChangesAsync();
        }
        catch (DbUpdateException)
        {
            return ServiceResult<User>.Fail(ServiceResult<User>.FormKey, "An account with this email already exists.");
        }

        return ServiceResult<User>.Ok(user);
    }

    private static string ResolveLastName(string currentLastName, string preferredName, string fullName)
    {
        if (string.IsNullOrWhiteSpace(fullName) || fullName.Equals(preferredName, StringComparison.OrdinalIgnoreCase))
            return currentLastName;

        const StringComparison compare = StringComparison.OrdinalIgnoreCase;
        if (fullName.StartsWith(preferredName + " ", compare))
            return fullName[(preferredName.Length + 1)..].Trim();

        var space = fullName.IndexOf(' ');
        return space >= 0 ? fullName[(space + 1)..].Trim() : currentLastName;
    }

    private static string HashToken(string token)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(token));
        return Convert.ToHexString(bytes);
    }

    // ---------------- Validation helpers ----------------
    /// <summary>Returns an error message, or null when valid. Outputs the normalised (trimmed, lowercase) email.</summary>
    private static string? ValidateEmail(string? raw, out string normalized)
    {
        normalized = (raw ?? string.Empty).Trim().ToLowerInvariant();
        if (normalized.Length == 0) return "Email is required.";
        if (normalized.Length > 254) return "Email is too long.";

        // MailAddress accepts things like "Name <a@b.com>", so require the parsed address to equal the input.
        if (!MailAddress.TryCreate(normalized, out var addr) || addr.Address != normalized)
            return "Enter a valid email address.";

        var domain = addr.Host;
        if (!domain.Contains('.') || domain.StartsWith('.') || domain.EndsWith('.'))
            return "Enter a valid email address.";

        return null;
    }

    private static string? ValidatePassword(string? password)
    {
        if (string.IsNullOrEmpty(password)) return "Password is required.";
        if (password.Length < MinPasswordLength) return $"Password must be at least {MinPasswordLength} characters.";
        if (password.Length > MaxPasswordLength) return $"Password must be {MaxPasswordLength} characters or fewer.";
        if (!password.Any(char.IsLetter) || !password.Any(char.IsDigit))
            return "Password must contain at least one letter and one number.";
        return null;
    }
}
