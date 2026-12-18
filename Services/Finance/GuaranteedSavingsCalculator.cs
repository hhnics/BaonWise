namespace BaonWise.Services.Finance;

/// <summary>Holds back a percent of the weekly allowance before daily guidance is calculated.</summary>
public static class GuaranteedSavingsCalculator
{
    public const decimal MaxPercent = 80m;

    public static decimal Reserve(decimal weeklyAllowance, decimal percent)
    {
        if (weeklyAllowance <= 0 || percent <= 0) return 0m;
        var clamped = percent > MaxPercent ? MaxPercent : percent;
        return Math.Round(weeklyAllowance * clamped / 100m, 2, MidpointRounding.AwayFromZero);
    }
}
