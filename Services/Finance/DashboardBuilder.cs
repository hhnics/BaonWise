using BaonWise.Models.Entities;
using BaonWise.Models.ViewModels;

namespace BaonWise.Services.Finance;

/// <summary>
/// Pure calculation: turns a user + their transactions into the DashboardViewModel the views already use.
/// Same maths as the old MockFinanceService, but fed by real data.
/// Amounts stay decimal. Period totals are summed in memory after a user-scoped query.
/// </summary>
public static class DashboardBuilder
{
    private static readonly string[] Palette = { "#456882", "#604536", "#9BB4C8", "#B68D6A", "#4D9470", "#D6A04B" };

    public static TransactionItemViewModel ToViewModel(Transaction t) => new()
    {
        Id = t.Id.ToString(),
        Description = t.Description,
        Category = t.Category,
        CategoryIcon = CategoryIcons.For(t.Category),
        Date = t.Date,
        Type = t.Type == TransactionType.Income ? "income" : "expense",
        Amount = t.Amount,
        Notes = t.Notes
    };

    public static DashboardViewModel Build(User user, IReadOnlyList<Transaction> transactions, IReadOnlyList<BudgetNotification>? notifications = null)
    {
        var today = DateTime.Today;
        var monthStart = new DateTime(today.Year, today.Month, 1);
        var weekStart = BudgetCalendar.WeekStart(today);
        var weekEnd = weekStart.AddDays(6);
        var schoolDays = user.SchoolDays.ToList();

        var items = transactions
            .OrderByDescending(t => t.Date)
            .ThenByDescending(t => t.CreatedAtUtc)
            .Select(ToViewModel)
            .ToList();

        var remainingSchoolDays = Enumerable.Range(0, 7)
            .Select(offset => weekStart.AddDays(offset))
            .Count(d => d >= today && schoolDays.Contains((int)d.DayOfWeek));

        var monthlyTxs = items.Where(t => t.Date >= monthStart && t.Date <= today).ToList();
        var monthlyIncome = monthlyTxs.Where(t => t.Type == "income").Sum(t => t.Amount);
        var monthlyExpenses = monthlyTxs.Where(t => t.Type == "expense").Sum(t => t.Amount);

        var weeklyExpenses = items
            .Where(t => t.Type == "expense" && t.Date.Date >= weekStart && t.Date.Date <= weekEnd)
            .Sum(t => t.Amount);
        var weeklyIncome = items
            .Where(t => t.Type == "income" && t.Date.Date >= weekStart && t.Date.Date <= weekEnd)
            .Sum(t => t.Amount);

        var spentToday = items
            .Where(t => t.Type == "expense" && t.Date.Date == today)
            .Sum(t => t.Amount);

        var weeklyBudget = user.WeeklyAllowance + weeklyIncome;
        var reserved = GuaranteedSavingsCalculator.Reserve(weeklyBudget, user.GuaranteedSavingsPercent);
        var guidance = FinanceGuidanceCalculator.CalculateDailyGuidance(
            weeklyBudget, weeklyExpenses, spentToday, reserved, remainingSchoolDays, schoolDays.Count,
            schoolDays.Contains((int)today.DayOfWeek), user.AccountType, user.IncomeFrequency);

        var advice = FinanceGuidanceCalculator.GenerateRuleBasedAdvice(
            user.FirstName, user.AccountType, user.IncomeFrequency, monthlyExpenses, user.MonthlyBudgetLimit,
            weeklyBudget - reserved - weeklyExpenses, remainingSchoolDays, items);

        var summaries = new List<PeriodSpendingSummaryViewModel>
        {
            SpendingSummaryCalculator.Summarize(transactions, weekStart, weekEnd, "Weekly"),
            SpendingSummaryCalculator.Summarize(transactions, monthStart, today, "Monthly"),
            SpendingSummaryCalculator.Summarize(transactions, new DateTime(today.Year, 1, 1), today, "Annual")
        };

        var (budgetTone, budgetStatus) = FinanceGuidanceCalculator.EvaluateBudgetStatus(monthlyExpenses, user.MonthlyBudgetLimit);

        var expenseTotal = Math.Max(1m, monthlyExpenses);
        var breakdown = monthlyTxs
            .Where(t => t.Type == "expense")
            .GroupBy(t => t.Category)
            .Select(g => new { g.Key, Sum = g.Sum(x => x.Amount) })
            .OrderByDescending(x => x.Sum)
            .Select((x, idx) => new CategoryExpenseSlice
            {
                Category = x.Key,
                Amount = x.Sum,
                Percentage = (int)Math.Round(x.Sum / expenseTotal * 100m),
                ColorHex = Palette[idx % Palette.Length]
            })
            .ToList();

        var cashFlow = items
            .GroupBy(t => new { t.Date.Year, t.Date.Month })
            .OrderBy(g => g.Key.Year).ThenBy(g => g.Key.Month)
            .Select(g => new MonthlyCashFlowPoint
            {
                MonthLabel = new DateTime(g.Key.Year, g.Key.Month, 1).ToString("MMM yyyy"),
                Income = g.Where(t => t.Type == "income").Sum(t => t.Amount),
                Expenses = g.Where(t => t.Type == "expense").Sum(t => t.Amount)
            })
            .ToList();

        var trajectory = Enumerable.Range(0, 7)
            .Select(offset =>
            {
                var day = today.AddDays(-6 + offset);
                return new DailySpendingPoint
                {
                    DayLabel = day.ToString("MMM dd"),
                    Amount = items.Where(t => t.Type == "expense" && t.Date.Date == day).Sum(t => t.Amount)
                };
            })
            .ToList();

        var programAndYear = string.Join(" • ",
            new[] { user.Course, user.YearLevel }.Where(s => !string.IsNullOrWhiteSpace(s)));

        return new DashboardViewModel
        {
            Student = new StudentProfileViewModel
            {
                FullName = user.FullName,
                FirstName = user.FirstName,
                Email = user.Email,
                MobileNumber = user.MobileNumber,
                AccountType = user.AccountType,
                School = user.School,
                Course = user.Course,
                YearLevel = user.YearLevel,
                Occupation = user.Occupation,
                IncomeSource = user.IncomeSource,
                IncomeFrequency = user.IncomeFrequency,
                ProgramAndYear = string.IsNullOrEmpty(programAndYear) ? user.AccountType : programAndYear,
                AvatarInitials = user.FirstName.Length > 0 ? user.FirstName[..1].ToUpperInvariant() : "?",
                DailyReminderEnabled = user.DailyReminderEnabled,
                SmsAlertsEnabled = user.SmsAlertsEnabled,
                PushAlertsEnabled = user.PushAlertsEnabled
            },
            Currency = new CurrencySettingsViewModel
            {
                Code = user.CurrencyCode,
                Symbol = CategoryIcons.SymbolFor(user.CurrencyCode)
            },
            WeeklyAllowance = user.WeeklyAllowance,
            WeeklyIncome = weeklyIncome,
            YearlyBudgetLimit = user.YearlyBudgetLimit,
            WeeklySpent = weeklyExpenses,
            DaysLeftInWeek = remainingSchoolDays,
            SchoolDays = schoolDays,
            MonthlyIncome = monthlyIncome,
            MonthlyExpenses = monthlyExpenses,
            MonthlyIncomeCount = monthlyTxs.Count(t => t.Type == "income"),
            MonthlyExpenseCount = monthlyTxs.Count(t => t.Type == "expense"),
            SpendingGuidance = guidance,
            MonthlyBudgetLimit = new MonthlyBudgetLimitViewModel
            {
                LimitAmount = user.MonthlyBudgetLimit,
                SpentAmount = monthlyExpenses,
                StatusLabel = budgetStatus,
                StatusTone = budgetTone
            },
            CashFlowSeries = cashFlow,
            ExpenseBreakdown = breakdown,
            NetCashFlow = new NetCashFlowSummaryViewModel
            {
                TotalInflow = monthlyIncome,
                TotalOutflow = monthlyExpenses,
                HealthLabel = monthlyIncome >= monthlyExpenses ? "Healthy Surplus" : "Monthly Deficit"
            },
            DailySpendingTrajectory = trajectory,
            RecentTransactions = items.Take(5).ToList(),
            AllTransactions = items,
            SpendingSummaries = summaries,
            GuaranteedSavings = new GuaranteedSavingsViewModel
            {
                Percent = user.GuaranteedSavingsPercent,
                ReservedAmount = reserved,
                SpendableAllowance = Math.Max(0m, weeklyBudget - reserved)
            },
            DailyAdvice = advice,
            Notifications = (notifications ?? Array.Empty<BudgetNotification>())
                .OrderByDescending(n => n.CreatedAtUtc)
                .Take(12)
                .Select(n => new NotificationItemViewModel
                {
                    Id = n.Id,
                    Channel = n.Channel,
                    Category = n.Category,
                    Title = n.Title,
                    Message = n.Message,
                    IsRead = n.IsRead
                })
                .ToList(),
            NewTransaction = new AddTransactionInputModel { Date = today }
        };
    }
}
