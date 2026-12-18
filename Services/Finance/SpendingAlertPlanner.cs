namespace BaonWise.Services.Finance;

public sealed class AlertPlanInput
{
    public DateTime Today { get; init; }
    public decimal SafeDailyLimit { get; init; }
    public decimal SpentToday { get; init; }
    public decimal MonthlySpent { get; init; }
    public decimal MonthlyLimit { get; init; }
    public decimal GuaranteedSavings { get; init; }
    public decimal WeeklyAllowance { get; init; }
    public decimal WeeklySpent { get; init; }
    public string WeekKey { get; init; } = string.Empty;
    public bool IncludeDailyReminder { get; init; }
    public bool DailyReminderEnabled { get; init; }
    public bool SmsAlertsEnabled { get; init; }
    public bool PushAlertsEnabled { get; init; }
    public string? MobileNumber { get; init; }
}

public sealed class PlannedAlert
{
    public required string DedupKey { get; init; }
    public required string Channel { get; init; }
    public required string Category { get; init; }
    public required string Title { get; init; }
    public required string Message { get; init; }
}

/// <summary>Decides which in-app, push, and SMS rows to store. Delivery is a separate step.</summary>
public static class SpendingAlertPlanner
{
    public static IReadOnlyList<PlannedAlert> Plan(AlertPlanInput input)
    {
        var drafts = new List<(string Key, string Category, string Title, string Message)>();
        var day = input.Today.ToString("yyyy-MM-dd");
        var weekKey = string.IsNullOrWhiteSpace(input.WeekKey) ? day : input.WeekKey;

        if (input.DailyReminderEnabled && input.IncludeDailyReminder)
        {
            drafts.Add((
                $"daily:{day}",
                "reminders",
                "Daily reminder",
                $"Safe spend today is {input.SafeDailyLimit:N2}. Planned savings (not a bank deposit): {input.GuaranteedSavings:N2}."));
        }

        if (input.SafeDailyLimit > 0 && input.SpentToday > input.SafeDailyLimit)
        {
            var high = input.SpentToday >= input.SafeDailyLimit * 2m;
            drafts.Add((
                $"over-today:{day}",
                "budget",
                high ? "Unusually high spending" : "Over today's limit",
                $"You have spent {input.SpentToday:N2} today, above the {input.SafeDailyLimit:N2} guidance."));
        }

        if (input.WeeklyAllowance > 0 && input.WeeklySpent >= input.WeeklyAllowance * 0.8m)
        {
            var over = input.WeeklySpent > input.WeeklyAllowance;
            drafts.Add((
                $"week:{weekKey}",
                "budget",
                over ? "Weekly budget exceeded" : "Approaching weekly budget",
                $"You have spent {input.WeeklySpent:N2} of your {input.WeeklyAllowance:N2} weekly allowance."));
        }

        if (input.MonthlyLimit > 0 && input.MonthlySpent >= input.MonthlyLimit * 0.8m)
        {
            var over = input.MonthlySpent > input.MonthlyLimit;
            drafts.Add((
                $"month:{input.Today:yyyy-MM}",
                "budget",
                over ? "Monthly budget exceeded" : "Approaching monthly budget",
                $"You have used {input.MonthlySpent:N2} of your {input.MonthlyLimit:N2} monthly limit."));
        }

        if (input.GuaranteedSavings > 0)
        {
            drafts.Add((
                $"savings:{weekKey}",
                "savings",
                "Planned savings",
                $"{input.GuaranteedSavings:N2} is reserved from this week's allowance. This is a plan, not money moved to a bank."));
        }

        var alerts = new List<PlannedAlert>();
        foreach (var draft in drafts)
        {
            Add(alerts, "InApp", draft);
            if (input.PushAlertsEnabled) Add(alerts, "Push", draft);
            if (input.SmsAlertsEnabled && !string.IsNullOrWhiteSpace(input.MobileNumber))
                Add(alerts, "Sms", draft);
        }

        return alerts;
    }

    private static void Add(List<PlannedAlert> alerts, string channel, (string Key, string Category, string Title, string Message) draft)
    {
        alerts.Add(new PlannedAlert
        {
            DedupKey = $"{channel.ToLowerInvariant()}:{draft.Key}",
            Channel = channel,
            Category = draft.Category,
            Title = draft.Title,
            Message = draft.Message
        });
    }
}
