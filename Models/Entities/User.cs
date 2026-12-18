namespace BaonWise.Models.Entities;

/// <summary>
/// ENCAPSULATION: state can only be changed through methods that enforce the rules
/// (private setters, private EF constructor, guarded behaviour methods).
/// </summary>
public class User : BaseEntity
{
    public const int MaxFailedLogins = 5;
    public static readonly TimeSpan LockoutDuration = TimeSpan.FromMinutes(10);

    private readonly List<Transaction> _transactions = new();

    // Required by Entity Framework. Never used by our own code.
    private User() { }

    public User(string email, string passwordHash, string firstName, string lastName)
    {
        Email = email;
        PasswordHash = passwordHash;
        FirstName = firstName;
        LastName = lastName;
    }

    // ---- Account / credentials ----
    public string Email { get; private set; } = string.Empty;
    public string PasswordHash { get; private set; } = string.Empty;
    public int FailedLoginCount { get; private set; }
    public DateTime? LockoutEndUtc { get; private set; }
    public DateTime? LastLoginUtc { get; private set; }
    public string? PasswordResetTokenHash { get; private set; }
    public DateTime? PasswordResetTokenExpiresUtc { get; private set; }

    // ---- Profile ----
    public string FirstName { get; private set; } = string.Empty;
    public string LastName { get; private set; } = string.Empty;
    public string MobileNumber { get; private set; } = string.Empty;
    public string AccountType { get; private set; } = "Student";
    public string School { get; private set; } = string.Empty;
    public string Course { get; private set; } = string.Empty;
    public string YearLevel { get; private set; } = string.Empty;
    public string Occupation { get; private set; } = string.Empty;
    public string IncomeSource { get; private set; } = "Allowance";
    public string IncomeFrequency { get; private set; } = "weekly";
    public string CurrencyCode { get; private set; } = "PHP";
    public decimal WeeklyAllowance { get; private set; } = 1500m;
    public decimal MonthlyBudgetLimit { get; private set; } = 6000m;
    public decimal YearlyBudgetLimit { get; private set; }
    public string SchoolDaysCsv { get; private set; } = "1,2,3,4,5";
    public decimal GuaranteedSavingsPercent { get; private set; }
    public bool DailyReminderEnabled { get; private set; } = true;
    public bool SmsAlertsEnabled { get; private set; }
    public bool PushAlertsEnabled { get; private set; } = true;
    public string TimeZoneId { get; private set; } = "Asia/Manila";
    public string DailyReminderTime { get; private set; } = "08:00";
    public string? ExternalProvider { get; private set; }
    public string? ExternalSubject { get; private set; }

    // Computed values (get-only, so EF does not map them to columns)
    public string FullName => $"{FirstName} {LastName}".Trim();

    public IReadOnlyList<int> SchoolDays =>
        SchoolDaysCsv.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                     .Select(int.Parse)
                     .ToList();

    public IReadOnlyCollection<Transaction> Transactions => _transactions;

    // ---- Behaviour ----
    public bool IsLockedOut(DateTime nowUtc) => LockoutEndUtc.HasValue && LockoutEndUtc.Value > nowUtc;

    public void RecordFailedLogin(DateTime nowUtc)
    {
        FailedLoginCount++;
        if (FailedLoginCount >= MaxFailedLogins)
        {
            LockoutEndUtc = nowUtc.Add(LockoutDuration);
            FailedLoginCount = 0;
        }
    }

    public void RecordSuccessfulLogin(DateTime nowUtc)
    {
        FailedLoginCount = 0;
        LockoutEndUtc = null;
        LastLoginUtc = nowUtc;
    }

    public void ChangePasswordHash(string newHash) => PasswordHash = newHash;

    public void ChangeEmail(string email) => Email = email;

    public void SetPasswordResetToken(string tokenHash, DateTime expiresUtc)
    {
        PasswordResetTokenHash = tokenHash;
        PasswordResetTokenExpiresUtc = expiresUtc;
    }

    public bool PasswordResetTokenMatches(string tokenHash, DateTime nowUtc) =>
        !string.IsNullOrEmpty(PasswordResetTokenHash) &&
        PasswordResetTokenHash == tokenHash &&
        PasswordResetTokenExpiresUtc.HasValue &&
        PasswordResetTokenExpiresUtc.Value > nowUtc;

    public void ClearPasswordResetToken()
    {
        PasswordResetTokenHash = null;
        PasswordResetTokenExpiresUtc = null;
        FailedLoginCount = 0;
        LockoutEndUtc = null;
    }

    public void UpdateProfile(
        string firstName, string lastName, string accountType, string school, string course, string yearLevel,
        string occupation, string incomeSource, string incomeFrequency, string currencyCode,
        decimal weeklyAllowance, decimal monthlyBudgetLimit, IEnumerable<int> schoolDays)
    {
        if (weeklyAllowance < 0) throw new ArgumentOutOfRangeException(nameof(weeklyAllowance));
        if (monthlyBudgetLimit < 0) throw new ArgumentOutOfRangeException(nameof(monthlyBudgetLimit));

        FirstName = firstName.Trim();
        LastName = lastName.Trim();
        AccountType = accountType;
        School = school.Trim();
        Course = course.Trim();
        YearLevel = yearLevel.Trim();
        Occupation = occupation.Trim();
        IncomeSource = string.IsNullOrWhiteSpace(incomeSource) ? "Allowance" : incomeSource.Trim();
        IncomeFrequency = incomeFrequency;
        CurrencyCode = currencyCode;
        WeeklyAllowance = weeklyAllowance;
        MonthlyBudgetLimit = monthlyBudgetLimit;
        SchoolDaysCsv = string.Join(',', schoolDays.Where(d => d is >= 0 and <= 6).Distinct().OrderBy(d => d));
    }

    public void UpdateBudget(decimal weeklyAllowance, decimal monthlyBudgetLimit, decimal yearlyBudgetLimit, IEnumerable<int> schoolDays)
    {
        if (weeklyAllowance < 0) throw new ArgumentOutOfRangeException(nameof(weeklyAllowance));
        if (monthlyBudgetLimit < 0) throw new ArgumentOutOfRangeException(nameof(monthlyBudgetLimit));
        if (yearlyBudgetLimit < 0) throw new ArgumentOutOfRangeException(nameof(yearlyBudgetLimit));
        WeeklyAllowance = weeklyAllowance;
        MonthlyBudgetLimit = monthlyBudgetLimit;
        YearlyBudgetLimit = yearlyBudgetLimit;
        SchoolDaysCsv = string.Join(',', schoolDays.Where(d => d is >= 0 and <= 6).Distinct().OrderBy(d => d));
    }

    public void SetGuaranteedSavingsPercent(decimal percent)
    {
        if (percent < 0 || percent > 80) throw new ArgumentOutOfRangeException(nameof(percent), "Guaranteed savings must be from 0 to 80 percent.");
        GuaranteedSavingsPercent = percent;
    }

    public void SetMobileNumber(string? mobileNumber)
    {
        var value = (mobileNumber ?? string.Empty).Trim();
        if (value.Length > 30) throw new ArgumentException("Mobile number is too long.", nameof(mobileNumber));
        MobileNumber = value;
    }

    public void SetAlertPreferences(bool dailyReminder, bool smsAlerts, bool pushAlerts)
    {
        DailyReminderEnabled = dailyReminder;
        SmsAlertsEnabled = smsAlerts;
        PushAlertsEnabled = pushAlerts;
    }

    public void SetReminderSchedule(string timeZoneId, string dailyReminderTime)
    {
        TimeZoneId = string.IsNullOrWhiteSpace(timeZoneId) ? "Asia/Manila" : timeZoneId.Trim();
        DailyReminderTime = dailyReminderTime;
    }

    public void LinkExternalLogin(string provider, string subject)
    {
        ExternalProvider = provider.Trim();
        ExternalSubject = subject.Trim();
    }
}
