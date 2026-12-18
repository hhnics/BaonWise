namespace BaonWise.Services.Finance;

/// <summary>Monday-start week used by the dashboard and by spending alerts.</summary>
public static class BudgetCalendar
{
    public static DateTime WeekStart(DateTime day)
    {
        var date = day.Date;
        var daysFromMonday = (int)date.DayOfWeek == 0 ? 6 : (int)date.DayOfWeek - 1;
        return date.AddDays(-daysFromMonday);
    }
}
