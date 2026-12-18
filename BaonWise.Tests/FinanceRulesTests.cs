using BaonWise.Models.Entities;
using BaonWise.Services;
using BaonWise.Services.Finance;
using BaonWise.Services.Notifications;
using NUnit.Framework;

namespace BaonWise.Tests;

public class FinanceRulesTests
{
    [Test]
    public void Reserve_TenPercentOfAllowance_ReturnsThatAmount()
    {
        var reserved = GuaranteedSavingsCalculator.Reserve(1500m, 10m);

        Assert.That(reserved, Is.EqualTo(150m));
    }

    [Test]
    public void Reserve_ZeroAllowance_ReturnsZero()
    {
        var reserved = GuaranteedSavingsCalculator.Reserve(0m, 10m);

        Assert.That(reserved, Is.EqualTo(0m));
    }

    [Test]
    public void Reserve_PercentAboveEighty_ClampsToEighty()
    {
        var reserved = GuaranteedSavingsCalculator.Reserve(1000m, 150m);

        Assert.That(reserved, Is.EqualTo(800m));
    }

    [Test]
    public void Summarize_SeparatesWeeklyExpensesFromLaterOnes()
    {
        var userId = Guid.NewGuid();
        var transactions = new List<Transaction>
        {
            Transaction.Create(TransactionType.Expense, userId, "Lunch", 100m, "Food", new DateTime(2026, 12, 16), null),
            Transaction.Create(TransactionType.Expense, userId, "January", 50m, "Food", new DateTime(2026, 1, 5), null),
            Transaction.Create(TransactionType.Income, userId, "Baon", 1500m, "Allowance", new DateTime(2026, 12, 15), null)
        };

        var weekly = SpendingSummaryCalculator.Summarize(transactions, new DateTime(2026, 12, 14), new DateTime(2026, 12, 20), "Weekly");
        var annual = SpendingSummaryCalculator.Summarize(transactions, new DateTime(2026, 1, 1), new DateTime(2026, 12, 31), "Annual");

        Assert.That(weekly.Expenses, Is.EqualTo(100m));
        Assert.That(weekly.Income, Is.EqualTo(1500m));
        Assert.That(annual.Expenses, Is.EqualTo(150m));
    }

    [Test]
    public void Summarize_EmptyList_ReturnsZeros()
    {
        var summary = SpendingSummaryCalculator.Summarize(Array.Empty<Transaction>(), DateTime.Today, DateTime.Today, "Weekly");

        Assert.That(summary.Income, Is.EqualTo(0m));
        Assert.That(summary.Expenses, Is.EqualTo(0m));
        Assert.That(summary.ExpenseCount, Is.EqualTo(0));
    }

    [Test]
    public void EvaluateBudgetStatus_OverBudget_IsDanger()
    {
        var (tone, label) = FinanceGuidanceCalculator.EvaluateBudgetStatus(1200m, 1000m);

        Assert.That(tone, Is.EqualTo("danger"));
        Assert.That(label, Is.EqualTo("Over Budget"));
    }

    [Test]
    public void Plan_DailyReminderWithoutMobile_SkipsSms()
    {
        var alerts = SpendingAlertPlanner.Plan(new AlertPlanInput
        {
            Today = new DateTime(2026, 12, 18),
            SafeDailyLimit = 200m,
            IncludeDailyReminder = true,
            DailyReminderEnabled = true,
            PushAlertsEnabled = true,
            SmsAlertsEnabled = true,
            MobileNumber = ""
        });

        Assert.That(alerts.Select(a => a.Channel), Is.EquivalentTo(new[] { "InApp", "Push" }));
    }

    [Test]
    public void Plan_OverDailyLimitWithMobile_IncludesSms()
    {
        var alerts = SpendingAlertPlanner.Plan(new AlertPlanInput
        {
            Today = new DateTime(2026, 12, 18),
            SafeDailyLimit = 100m,
            SpentToday = 150m,
            DailyReminderEnabled = false,
            PushAlertsEnabled = true,
            SmsAlertsEnabled = true,
            MobileNumber = "09171234567"
        });

        Assert.That(alerts.Any(a => a.Channel == "Sms" && a.Category == "budget"), Is.True);
    }

    [Test]
    public void Plan_WeeklySpendAtEightyPercent_WarnsOncePerChannel()
    {
        var alerts = SpendingAlertPlanner.Plan(new AlertPlanInput
        {
            Today = new DateTime(2026, 12, 18),
            WeeklyAllowance = 1000m,
            WeeklySpent = 800m,
            WeekKey = "2026-12-14",
            PushAlertsEnabled = false,
            SmsAlertsEnabled = false
        });

        Assert.That(alerts, Has.Count.EqualTo(1));
        Assert.That(alerts[0].Title, Is.EqualTo("Approaching weekly budget"));
        Assert.That(alerts[0].Channel, Is.EqualTo("InApp"));
    }

    [Test]
    public void Guidance_UsesBalanceAfterSavings()
    {
        var guidance = FinanceGuidanceCalculator.CalculateDailyGuidance(1000m, 0m, 0m, 100m, 1, 5, true, "Student", "weekly");

        Assert.That(guidance.SafeDailyLimit, Is.EqualTo(180m));
        Assert.That(guidance.RemainingToday, Is.EqualTo(180m));
    }

    [Test]
    public void Guidance_ZeroSavings_StillSplitsTheAllowance()
    {
        var guidance = FinanceGuidanceCalculator.CalculateDailyGuidance(1000m, 100m, 100m, 0m, 1, 4, true, "Student", "weekly");

        Assert.That(guidance.SafeDailyLimit, Is.EqualTo(250m));
        Assert.That(guidance.RemainingToday, Is.EqualTo(150m));
        Assert.That(guidance.TipMessage, Does.Contain("4 school days"));
        Assert.That(guidance.TipMessage, Does.Contain("150.00 is left today"));
    }

    [Test]
    public void Guidance_ZeroBudget_DoesNotInventADailyLimit()
    {
        var guidance = FinanceGuidanceCalculator.CalculateDailyGuidance(0m, 0m, 0m, 0m, 5, 5, true, "Student", "weekly");

        Assert.That(guidance.SafeDailyLimit, Is.EqualTo(0m));
        Assert.That(guidance.StatusBadge, Is.EqualTo("No Active Budget"));
    }

    [Test]
    public void ToE164_PhilippineMobile_AddsCountryCode()
    {
        Assert.That(PhoneNumberFormatter.ToE164("09171234567"), Is.EqualTo("+639171234567"));
    }

    [Test]
    public void ReminderWindow_MatchesTheConfiguredLocalMinute()
    {
        var user = new User("ana@student.edu", "hash", "Ana", "Cruz");
        var zone = BudgetMonitor.ResolveZone("UTC");
        var local = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, zone);
        user.SetReminderSchedule("UTC", local.ToString("HH:mm"));

        Assert.That(BudgetMonitor.IsReminderWindow(user, DateTime.UtcNow), Is.True);

        user.SetReminderSchedule("UTC", local.AddHours(4).ToString("HH:mm"));
        Assert.That(BudgetMonitor.IsReminderWindow(user, DateTime.UtcNow), Is.False);
    }

    [Test]
    public void Create_ZeroAmount_Throws()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() =>
            Transaction.Create(TransactionType.Expense, Guid.NewGuid(), "Snack", 0m, "Food", DateTime.Today, null));
    }
}
