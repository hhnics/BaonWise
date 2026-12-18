using BaonWise.Models.ViewModels;

namespace BaonWise.Services;

/// <summary>
/// Philippine Peso sample data service for BaonWise demonstration mode.
/// </summary>
public class MockFinanceService : IMockFinanceService
{
    private readonly List<TransactionItemViewModel> _transactions;
    private readonly StudentProfileViewModel _student;
    private readonly decimal _weeklyAllowance = 2500m;
    private readonly decimal _monthlyBudgetLimit = 10000m;
    private readonly List<int> _schoolDays = new() { 1, 2, 3, 4, 5 }; // Mon-Fri

    public MockFinanceService()
    {
        _student = new StudentProfileViewModel
        {
            FullName = "J",
            FirstName = "J",
            Email = "student@baonwise.ph",
            School = "State University",
            Course = "BS Computer Science",
            YearLevel = "2nd Year",
            ProgramAndYear = "BS Computer Science • 2nd Year",
            AvatarInitials = "J"
        };

        var today = DateTime.Today;
        _transactions = new List<TransactionItemViewModel>
        {
            new() { Id = "tx-101", Description = "Lunch & Bottled Water", Category = "Food & Baon", CategoryIcon = "utensils", Date = today, Type = "expense", Amount = 115m, Notes = "Campus meal" },
            new() { Id = "tx-102", Description = "Jeepney & LRT Commute Pass", Category = "Transportation", CategoryIcon = "bus", Date = today, Type = "expense", Amount = 78m, Notes = "Roundtrip campus commute" },
            new() { Id = "tx-103", Description = "Weekly Allowance Transfer", Category = "Allowance", CategoryIcon = "wallet", Date = today.AddDays(-1), Type = "income", Amount = 2500m, Notes = "Weekly baon" },
            new() { Id = "tx-104", Description = "Thesis Printing & Binding", Category = "School Supplies", CategoryIcon = "book-open", Date = today.AddDays(-2), Type = "expense", Amount = 240m, Notes = "Chapter 1-3 draft" },
            new() { Id = "tx-105", Description = "Iced Coffee Study Session", Category = "Snacks & Coffee", CategoryIcon = "coffee", Date = today.AddDays(-3), Type = "expense", Amount = 145m, Notes = "Group review" },
            new() { Id = "tx-106", Description = "Mobile Data Load Promo", Category = "Utilities & Load", CategoryIcon = "smartphone", Date = today.AddDays(-5), Type = "expense", Amount = 299m, Notes = "Monthly student plan" },
            new() { Id = "tx-107", Description = "Peer Math Tutoring Stipend", Category = "Side Hustle", CategoryIcon = "laptop", Date = today.AddDays(-6), Type = "income", Amount = 1500m, Notes = "2-hour review session" },
            new() { Id = "tx-108", Description = "Dormitory Monthly Share", Category = "Housing & Dorm", CategoryIcon = "home", Date = today.AddDays(-8), Type = "expense", Amount = 3500m, Notes = "Shared dorm rent" },
            new() { Id = "tx-109", Description = "Monthly Allowance Deposit", Category = "Allowance", CategoryIcon = "wallet", Date = today.AddDays(-12), Type = "income", Amount = 7500m, Notes = "Main monthly baon" },
            new() { Id = "tx-110", Description = "Weekly Grocery & Pantry Stock", Category = "Food & Baon", CategoryIcon = "utensils", Date = today.AddDays(-10), Type = "expense", Amount = 980m, Notes = "Breakfast & snacks" },
            new() { Id = "tx-111", Description = "Campus Org Shirt & Dues", Category = "Personal & Org", CategoryIcon = "receipt", Date = today.AddDays(-14), Type = "expense", Amount = 450m, Notes = "IT Society fee" }
        };
    }

    public IReadOnlyList<TransactionItemViewModel> GetAllTransactions()
        => _transactions.OrderByDescending(t => t.Date).ToList();

    public TransactionItemViewModel AddMockTransaction(AddTransactionInputModel input)
    {
        var icon = input.Category switch
        {
            "Food & Baon" => "utensils",
            "Transportation" => "bus",
            "School Supplies" => "book-open",
            "Snacks & Coffee" => "coffee",
            "Utilities & Load" => "smartphone",
            "Housing & Dorm" => "home",
            "Allowance" => "wallet",
            "Side Hustle" => "laptop",
            _ => "receipt"
        };

        var created = new TransactionItemViewModel
        {
            Id = $"tx-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}",
            Description = input.Description.Trim(),
            Category = input.Category,
            CategoryIcon = icon,
            Date = input.Date,
            Type = input.Type,
            Amount = input.Amount,
            Notes = input.Notes?.Trim()
        };

        _transactions.Insert(0, created);
        return created;
    }

    public DashboardViewModel GetDashboardViewModel()
    {
        var today = DateTime.Today;
        var monthStart = new DateTime(today.Year, today.Month, 1);
        var weekStart = today.AddDays(-((int)today.DayOfWeek == 0 ? 6 : (int)today.DayOfWeek - 1));
        var weekEnd = weekStart.AddDays(6);

        var remainingSchoolDays = Enumerable.Range(0, 7)
            .Select(offset => weekStart.AddDays(offset))
            .Count(d => d >= today && _schoolDays.Contains((int)d.DayOfWeek));

        var monthlyTxs = _transactions.Where(t => t.Date >= monthStart && t.Date <= today).ToList();
        var monthlyIncome = monthlyTxs.Where(t => t.Type == "income").Sum(t => t.Amount);
        var monthlyExpenses = monthlyTxs.Where(t => t.Type == "expense").Sum(t => t.Amount);
        var monthlyIncomeCount = monthlyTxs.Count(t => t.Type == "income");
        var monthlyExpenseCount = monthlyTxs.Count(t => t.Type == "expense");

        var weeklyExpenses = _transactions
            .Where(t => t.Type == "expense" && t.Date.Date >= weekStart && t.Date.Date <= weekEnd)
            .Sum(t => t.Amount);

        var spentToday = _transactions
            .Where(t => t.Type == "expense" && t.Date.Date == today)
            .Sum(t => t.Amount);

        var weeklyRemaining = _weeklyAllowance - weeklyExpenses;
        var isSchoolDayToday = _schoolDays.Contains((int)today.DayOfWeek);
        var guidance = FinanceGuidanceCalculator.CalculateDailyGuidance(
            _weeklyAllowance,
            weeklyExpenses,
            spentToday,
            0m,
            remainingSchoolDays,
            _schoolDays.Count,
            isSchoolDayToday,
            _student.AccountType,
            _student.IncomeFrequency);

        var (budgetTone, budgetStatus) = FinanceGuidanceCalculator.EvaluateBudgetStatus(monthlyExpenses, _monthlyBudgetLimit);

        // Breakdown by category (strictly from actual transactions)
        var expenseTotal = Math.Max(1m, monthlyExpenses);
        var palette = new[] { "#456882", "#604536", "#9BB4C8", "#B68D6A", "#4D9470", "#D6A04B" };
        var breakdown = monthlyTxs
            .Where(t => t.Type == "expense")
            .GroupBy(t => t.Category)
            .Select((g, idx) =>
            {
                var sum = g.Sum(x => x.Amount);
                return new CategoryExpenseSlice
                {
                    Category = g.Key,
                    Amount = sum,
                    Percentage = (int)Math.Round((sum / expenseTotal) * 100m),
                    ColorHex = palette[idx % palette.Length]
                };
            })
            .OrderByDescending(x => x.Amount)
            .ToList();

        // Monthly Income vs Expenses derived strictly from actual transactions (no fabricated history)
        var cashFlowSeries = _transactions
            .GroupBy(t => new { t.Date.Year, t.Date.Month })
            .OrderBy(g => g.Key.Year).ThenBy(g => g.Key.Month)
            .Select(g => new MonthlyCashFlowPoint
            {
                MonthLabel = new DateTime(g.Key.Year, g.Key.Month, 1).ToString("MMM yyyy"),
                Income = g.Where(t => t.Type == "income").Sum(t => t.Amount),
                Expenses = g.Where(t => t.Type == "expense").Sum(t => t.Amount)
            })
            .ToList();

        // Daily Spending Trajectory (last 7 days strictly from actual transactions)
        var trajectory = Enumerable.Range(0, 7)
            .Select(offset =>
            {
                var day = today.AddDays(-6 + offset);
                var daySum = _transactions
                    .Where(t => t.Type == "expense" && t.Date.Date == day)
                    .Sum(t => t.Amount);
                return new DailySpendingPoint
                {
                    DayLabel = day.ToString("MMM dd"),
                    Amount = daySum
                };
            })
            .ToList();

        var ordered = _transactions.OrderByDescending(t => t.Date).ToList();

        return new DashboardViewModel
        {
            Student = _student,
            Currency = new CurrencySettingsViewModel { Code = "PHP", Symbol = "₱" },
            WeeklyAllowance = _weeklyAllowance,
            WeeklySpent = weeklyExpenses,
            DaysLeftInWeek = remainingSchoolDays,
            SchoolDays = _schoolDays,
            MonthlyIncome = monthlyIncome,
            MonthlyExpenses = monthlyExpenses,
            MonthlyIncomeCount = monthlyIncomeCount,
            MonthlyExpenseCount = monthlyExpenseCount,
            SpendingGuidance = guidance,
            MonthlyBudgetLimit = new MonthlyBudgetLimitViewModel
            {
                LimitAmount = _monthlyBudgetLimit,
                SpentAmount = monthlyExpenses,
                StatusLabel = budgetStatus,
                StatusTone = budgetTone
            },
            CashFlowSeries = cashFlowSeries,
            ExpenseBreakdown = breakdown,
            NetCashFlow = new NetCashFlowSummaryViewModel
            {
                TotalInflow = monthlyIncome,
                TotalOutflow = monthlyExpenses,
                HealthLabel = monthlyIncome >= monthlyExpenses ? "Healthy Surplus" : "Monthly Deficit"
            },
            DailySpendingTrajectory = trajectory,
            RecentTransactions = ordered.Take(5).ToList(),
            AllTransactions = ordered,
            NewTransaction = new AddTransactionInputModel { Date = today }
        };
    }

    public ModulePreviewViewModel GetModulePreview(string moduleName)
    {
        var dashboard = GetDashboardViewModel();
        return new ModulePreviewViewModel
        {
            Student = _student,
            PageTitle = moduleName,
            BreadcrumbLabel = moduleName,
            Transactions = dashboard.AllTransactions,
            WeeklyAllowance = dashboard.WeeklyAllowance,
            WeeklyRemaining = dashboard.WeeklyRemainingBalance,
            MonthlyBudgetLimit = dashboard.MonthlyBudgetLimit.LimitAmount,
            MonthlyExpenses = dashboard.MonthlyExpenses
        };
    }
}
