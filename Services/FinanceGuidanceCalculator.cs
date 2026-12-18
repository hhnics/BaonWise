using BaonWise.Models.ViewModels;

namespace BaonWise.Services;

public static class FinanceGuidanceCalculator
{
    public static (string Tone, string Label) EvaluateBudgetStatus(decimal spent, decimal limit)
    {
        if (limit <= 0m) return ("slate", "No Active Budget");
        var exactPercent = (spent / limit) * 100m;
        if (exactPercent > 100m) return ("danger", "Over Budget");
        if (exactPercent == 100m) return ("danger", "Limit Reached");
        if (exactPercent >= 80m) return ("warning", "Approaching Limit");
        return ("success", "Healthy");
    }

    public static decimal CalculatePlannedSavings(decimal budgetOrIncome, string mode, decimal value, bool isPaused)
    {
        if (isPaused || budgetOrIncome <= 0m || value <= 0m) return 0m;
        if (mode == "percentage")
        {
            return Math.Round(budgetOrIncome * (Math.Min(100m, value) / 100m), 2);
        }
        return Math.Min(budgetOrIncome, Math.Round(value, 2));
    }

    public static SpendingGuidanceViewModel CalculateDailyGuidance(
        decimal periodBudget,
        decimal periodSpent,
        decimal spentToday,
        decimal plannedSavings,
        int remainingApplicableDays,
        int schoolDayCount,
        bool isApplicableDayToday,
        string accountType,
        string incomeFrequency)
    {
        var remainingBudget = periodBudget - plannedSavings - periodSpent;
        var dayCount = schoolDayCount > 0 ? schoolDayCount : 0;
        var afterSavings = Math.Max(0m, periodBudget - plannedSavings);
        var equalDaily = dayCount > 0
            ? Math.Round(afterSavings / dayCount, 2, MidpointRounding.AwayFromZero)
            : 0m;

        if (periodBudget <= 0m)
        {
            return new SpendingGuidanceViewModel
            {
                SafeDailyLimit = 0m,
                SpentToday = spentToday,
                RemainingToday = 0m,
                RemainingDays = remainingApplicableDays,
                StatusBadge = "No Active Budget",
                Headline = "Set a budget to unlock daily guidance",
                TipMessage = "Configure your budget amount and schedule in Budget Plan or Settings to see your recommended daily spending."
            };
        }

        if (dayCount <= 0)
        {
            return new SpendingGuidanceViewModel
            {
                SafeDailyLimit = 0m,
                SpentToday = spentToday,
                RemainingToday = 0m,
                RemainingDays = remainingApplicableDays,
                StatusBadge = "Setup Needed",
                Headline = "Select your active school days",
                TipMessage = "Choose at least one active day so the weekly allowance can be divided equally."
            };
        }

        var recommendedToday = equalDaily;
        var remainingToday = isApplicableDayToday ? recommendedToday - spentToday : 0m;

        var dayWord = accountType is "Student" or "Working Student" ? "school" : "budget";
        var dayLabel = dayCount == 1 ? $"{dayWord} day" : $"{dayWord} days";
        string statusBadge;
        string headline;
        string tip;

        if (!isApplicableDayToday)
        {
            statusBadge = "Off Day";
            headline = $"₱{recommendedToday:N2} per remaining {dayLabel}";
            tip = $"Today is marked as a non-{(accountType is "Student" or "Working Student" ? "school" : "working")} day. Keep spending minimal to preserve your ₱{remainingBudget:N2} balance.";
        }
        else if (spentToday > recommendedToday)
        {
            var high = spentToday >= recommendedToday * 2m;
            statusBadge = high ? "Unusually high spending" : "Over today's limit";
            headline = statusBadge;
            tip = $"You have spent ₱{spentToday:N2} today, above the ₱{recommendedToday:N2} guidance.";
        }
        else if (incomeFrequency == "irregular")
        {
            statusBadge = "Irregular Income";
            headline = $"₱{recommendedToday:N2} recommended today";
            tip = $"With irregular income, keeping a buffer is key. You have ₱{remainingToday:N2} left for today's target.";
        }
        else
        {
            statusBadge = "On Pace";
            headline = $"₱{recommendedToday:N2} recommended today";
            tip = $"Today's limit is ₱{recommendedToday:N2}, the allowance after savings split across {dayCount} {dayLabel}. You spent ₱{spentToday:N2}, so ₱{remainingToday:N2} is left today.";
        }

        return new SpendingGuidanceViewModel
        {
            SafeDailyLimit = recommendedToday,
            SpentToday = spentToday,
            RemainingToday = remainingToday,
            RemainingDays = remainingApplicableDays,
            StatusBadge = statusBadge,
            Headline = headline,
            TipMessage = tip
        };
    }

    public static DailyAdviceViewModel GenerateRuleBasedAdvice(
        string preferredName,
        string accountType,
        string incomeFrequency,
        decimal monthlySpent,
        decimal monthlyLimit,
        decimal weeklyRemaining,
        int remainingApplicableDays,
        IReadOnlyList<TransactionItemViewModel> transactions)
    {
        var name = string.IsNullOrWhiteSpace(preferredName) ? "J" : preferredName;

        if (transactions.Count == 0)
        {
            return new DailyAdviceViewModel
            {
                Tag = "Getting Started",
                Message = $"Hi, {name}! Record your first income or expense and set a budget to receive tailored financial guidance."
            };
        }

        if (monthlyLimit > 0m)
        {
            var pct = (monthlySpent / monthlyLimit) * 100m;
            if (pct >= 100m)
            {
                return new DailyAdviceViewModel
                {
                    Tag = "Budget Alert",
                    Message = $"Hi, {name}! You've reached {pct:N0}% of your monthly limit. Pause non-essential purchases and review upcoming bills."
                };
            }
            if (pct >= 80m)
            {
                return new DailyAdviceViewModel
                {
                    Tag = "Approaching Limit",
                    Message = $"Hi, {name}! You've used {pct:N0}% of your budget. Review your upcoming expenses before making optional purchases."
                };
            }
        }

        if (incomeFrequency == "irregular")
        {
            return new DailyAdviceViewModel
            {
                Tag = "Irregular Income",
                Message = "Your recorded income is currently irregular. Consider keeping a portion available in your emergency fund for future essential expenses."
            };
        }

        if (accountType is "Student" or "Working Student")
        {
            if (remainingApplicableDays > 0 && weeklyRemaining > 0m && weeklyRemaining < 500m)
            {
                return new DailyAdviceViewModel
                {
                    Tag = "School-Day Pacing",
                    Message = $"You still have {remainingApplicableDays} school day(s) remaining. Make sure to reserve enough money for transportation and meals."
                };
            }
            return new DailyAdviceViewModel
            {
                Tag = accountType == "Working Student" ? "Work & Study Balance" : "Allowance Habit",
                Message = accountType == "Working Student"
                    ? "Separate your essential school and commute costs from employment income, and set aside a small share for savings."
                    : "Setting aside your transportation fare first helps protect your daily meal budget and leaves room for savings."
            };
        }

        if (accountType == "Employed")
        {
            return new DailyAdviceViewModel
            {
                Tag = "Payday Planning",
                Message = "Review your upcoming recurring bills and keep your emergency fund target on track before your next payday."
            };
        }

        if (accountType is "Freelancer / Self-employed" or "Business Owner")
        {
            return new DailyAdviceViewModel
            {
                Tag = "Cash Flow Buffer",
                Message = "Set aside a fixed percentage of every client or business payout to smooth out slower weeks."
            };
        }

        return new DailyAdviceViewModel
        {
            Tag = "Smart Habit",
            Message = "Review your top spending categories each week and move unused budget into your savings goal."
        };
    }
}
