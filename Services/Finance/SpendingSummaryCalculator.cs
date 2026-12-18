using BaonWise.Models.Entities;
using BaonWise.Models.ViewModels;

namespace BaonWise.Services.Finance;

public static class SpendingSummaryCalculator
{
    public static PeriodSpendingSummaryViewModel Summarize(
        IEnumerable<Transaction> transactions, DateTime start, DateTime endInclusive, string label)
    {
        var rows = transactions.Where(t => t.Date.Date >= start.Date && t.Date.Date <= endInclusive.Date).ToList();
        var income = rows.Where(t => t.Type == TransactionType.Income).Sum(t => t.Amount);
        var expenses = rows.Where(t => t.Type == TransactionType.Expense).Sum(t => t.Amount);
        return new PeriodSpendingSummaryViewModel
        {
            PeriodLabel = label,
            RangeLabel = $"{start:MMM d} – {endInclusive:MMM d, yyyy}",
            Income = income,
            Expenses = expenses,
            ExpenseCount = rows.Count(t => t.Type == TransactionType.Expense)
        };
    }
}
