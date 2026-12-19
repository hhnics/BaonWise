using System.ComponentModel.DataAnnotations;

namespace BaonWise.Models.ViewModels;

public class DashboardViewModel
{
    public StudentProfileViewModel Student { get; set; } = new();
    public CurrencySettingsViewModel Currency { get; set; } = new();

    // Row 1: Financial KPI cards
    public decimal WeeklyAllowance { get; set; }
    public decimal WeeklyIncome { get; set; }
    public decimal YearlyBudgetLimit { get; set; }
    public decimal WeeklySpent { get; set; }
    public decimal WeeklyRemainingBalance => WeeklyAllowance + WeeklyIncome - WeeklySpent - (GuaranteedSavings?.ReservedAmount ?? 0m);
    public int DaysLeftInWeek { get; set; }
    public List<int> SchoolDays { get; set; } = new() { 1, 2, 3, 4, 5 };
    public decimal MonthlyIncome { get; set; }
    public decimal MonthlyExpenses { get; set; }
    public int MonthlyIncomeCount { get; set; }
    public int MonthlyExpenseCount { get; set; }

    // Row 2: Budget monitoring
    public SpendingGuidanceViewModel SpendingGuidance { get; set; } = new();
    public MonthlyBudgetLimitViewModel MonthlyBudgetLimit { get; set; } = new();

    // Row 3: Financial charts (Income vs Expenses & Expense Breakdown)
    public List<MonthlyCashFlowPoint> CashFlowSeries { get; set; } = new();
    public List<CategoryExpenseSlice> ExpenseBreakdown { get; set; } = new();

    // Row 4: Monthly Net Cash Flow & Daily Spending Trajectory
    public NetCashFlowSummaryViewModel NetCashFlow { get; set; } = new();
    public List<DailySpendingPoint> DailySpendingTrajectory { get; set; } = new();

    // Row 5: Recent 5 Transactions + Full Ledger for client-side modules
    public List<TransactionItemViewModel> RecentTransactions { get; set; } = new();
    public List<TransactionItemViewModel> AllTransactions { get; set; } = new();

    public List<PeriodSpendingSummaryViewModel> SpendingSummaries { get; set; } = new();
    public GuaranteedSavingsViewModel GuaranteedSavings { get; set; } = new();
    public DailyAdviceViewModel DailyAdvice { get; set; } = new();
    public List<NotificationItemViewModel> Notifications { get; set; } = new();

    // Modal form binding
    public AddTransactionInputModel NewTransaction { get; set; } = new();
}

public class StudentProfileViewModel
{
    public string FullName { get; set; } = "J";
    public string FirstName { get; set; } = "J";
    public string Email { get; set; } = "user@baonwise.demo";
    public string MobileNumber { get; set; } = string.Empty;
    public string AccountType { get; set; } = "Student";
    public string School { get; set; } = "State University";
    public string Course { get; set; } = "BS Computer Science";
    public string YearLevel { get; set; } = "2nd Year";
    public string Occupation { get; set; } = string.Empty;
    public string IncomeSource { get; set; } = "Allowance";
    public string IncomeFrequency { get; set; } = "weekly";
    public string ProgramAndYear { get; set; } = "Student";
    public string AvatarInitials { get; set; } = "J";
    public bool DailyReminderEnabled { get; set; } = true;
    public bool SmsAlertsEnabled { get; set; }
    public bool PushAlertsEnabled { get; set; } = true;
}

public class CurrencySettingsViewModel
{
    public string Code { get; set; } = "PHP";
    public string Symbol { get; set; } = "₱";
}

public class SpendingGuidanceViewModel
{
    public decimal SafeDailyLimit { get; set; }
    public decimal SpentToday { get; set; }
    public decimal RemainingToday { get; set; }
    public int RemainingDays { get; set; }
    public string StatusBadge { get; set; } = "On Pace";
    public string Headline { get; set; } = string.Empty;
    public string TipMessage { get; set; } = string.Empty;
}

public class DailyAdviceViewModel
{
    public string Tag { get; set; } = "Smart Habit";
    public string Message { get; set; } = string.Empty;
}

public class MonthlyBudgetLimitViewModel
{
    public decimal LimitAmount { get; set; }
    public decimal SpentAmount { get; set; }
    public decimal RemainingAmount => LimitAmount - SpentAmount;
    public int PercentUsed => LimitAmount > 0 ? (int)Math.Round((SpentAmount / LimitAmount) * 100m) : 0;
    public string StatusLabel { get; set; } = "Healthy";
    public string StatusTone { get; set; } = "success"; // success | warning | danger
}

public class MonthlyCashFlowPoint
{
    public string MonthLabel { get; set; } = string.Empty;
    public decimal Income { get; set; }
    public decimal Expenses { get; set; }
}

public class CategoryExpenseSlice
{
    public string Category { get; set; } = string.Empty;
    public decimal Amount { get; set; }
    public int Percentage { get; set; }
    public string ColorHex { get; set; } = "#456882";
}

public class NetCashFlowSummaryViewModel
{
    public decimal TotalInflow { get; set; }
    public decimal TotalOutflow { get; set; }
    public decimal NetAmount => TotalInflow - TotalOutflow;
    public decimal SavingsRatePercent => TotalInflow > 0 ? Math.Round((NetAmount / TotalInflow) * 100m, 1) : 0m;
    public string HealthLabel { get; set; } = "Healthy Surplus";
}

public class DailySpendingPoint
{
    public string DayLabel { get; set; } = string.Empty;
    public decimal Amount { get; set; }
}

public class TransactionItemViewModel
{
    public string Id { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string CategoryIcon { get; set; } = "wallet";
    public DateTime Date { get; set; }
    public string Type { get; set; } = "expense"; // "income" | "expense"
    public decimal Amount { get; set; }
    public string? Notes { get; set; }
}

public class AddTransactionInputModel
{
    [Required]
    public string Type { get; set; } = "expense";

    [Required, StringLength(120)]
    public string Description { get; set; } = string.Empty;

    [Required, Range(0.01, 10000000)]
    public decimal Amount { get; set; }

    [Required]
    public string Category { get; set; } = "Food & Baon";

    [Required]
    public DateTime Date { get; set; } = DateTime.Today;

    [StringLength(200)]
    public string? Notes { get; set; }
}

public class PeriodSpendingSummaryViewModel
{
    public string PeriodLabel { get; set; } = string.Empty;
    public string RangeLabel { get; set; } = string.Empty;
    public decimal Income { get; set; }
    public decimal Expenses { get; set; }
    public decimal Net => Income - Expenses;
    public int ExpenseCount { get; set; }
}

public class GuaranteedSavingsViewModel
{
    public decimal Percent { get; set; }
    public decimal ReservedAmount { get; set; }
    public decimal SpendableAllowance { get; set; }
}

public class NotificationItemViewModel
{
    public Guid Id { get; set; }
    public string Channel { get; set; } = "InApp";
    public string ChannelLabel => Channel switch
    {
        "Sms" => "SMS",
        "Push" => "Push",
        _ => "In-app"
    };
    public string Category { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public bool IsRead { get; set; }
}

public class SaveWeeklyBudgetInput
{
    [Range(0, 10000000)]
    public decimal WeeklyAllowance { get; set; }

    [Range(0, 10000000)]
    public decimal MonthlyBudgetLimit { get; set; }

    [Range(0, 100000000)]
    public decimal YearlyBudgetLimit { get; set; }

    public List<int> SchoolDays { get; set; } = new();
}

public class SaveGuaranteedSavingsInput
{
    [Range(0, 80)]
    public decimal Percent { get; set; }
}

public class SaveAlertSettingsInput
{
    [StringLength(30)]
    public string? MobileNumber { get; set; }
    public bool DailyReminderEnabled { get; set; } = true;
    public bool SmsAlertsEnabled { get; set; }
    public bool PushAlertsEnabled { get; set; } = true;
    [StringLength(64)]
    public string? TimeZoneId { get; set; }
    [StringLength(5)]
    public string? DailyReminderTime { get; set; }
}

public class PushSubscribeInput
{
    [Required, StringLength(1000, MinimumLength = 12)]
    public string Endpoint { get; set; } = string.Empty;

    [Required, StringLength(200)]
    public string P256dh { get; set; } = string.Empty;

    [Required, StringLength(200)]
    public string Auth { get; set; } = string.Empty;
}

public class ModulePreviewViewModel
{
    public StudentProfileViewModel Student { get; set; } = new();
    public string PageTitle { get; set; } = string.Empty;
    public string BreadcrumbLabel { get; set; } = string.Empty;
    public string Subtitle { get; set; } = string.Empty;
    public string PhaseNote { get; set; } = string.Empty;
    public List<TransactionItemViewModel> Transactions { get; set; } = new();
    public decimal WeeklyAllowance { get; set; }
    public decimal WeeklyRemaining { get; set; }
    public decimal MonthlyBudgetLimit { get; set; }
    public decimal MonthlyExpenses { get; set; }
}
