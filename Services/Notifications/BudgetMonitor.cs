using BaonWise.Data;
using BaonWise.Models.Entities;
using BaonWise.Services.Finance;
using Microsoft.EntityFrameworkCore;

namespace BaonWise.Services.Notifications;

public interface IBudgetMonitor
{
    Task SyncAsync(Guid userId, CancellationToken cancellationToken = default);
    Task SyncAllAsync(CancellationToken cancellationToken = default);
}

/// <summary>
/// Creates deduplicated alerts from real balances, then asks the dispatcher to deliver browser push.
/// ponytail: one process scans every user on an interval. A second web server could race a send;
/// the unique DedupKey stops duplicate rows, and DeliveryStatus stops a second send after the first commit.
/// </summary>
public class BudgetMonitor : IBudgetMonitor
{
    private readonly ApplicationDbContext _db;
    private readonly INotificationDispatcher _dispatcher;

    public BudgetMonitor(ApplicationDbContext db, INotificationDispatcher dispatcher)
    {
        _db = db;
        _dispatcher = dispatcher;
    }

    public async Task SyncAllAsync(CancellationToken cancellationToken = default)
    {
        var ids = await _db.Users.AsNoTracking().Select(u => u.Id).ToListAsync(cancellationToken);
        foreach (var id in ids)
        {
            cancellationToken.ThrowIfCancellationRequested();
            await SyncAsync(id, cancellationToken);
        }
    }

    public async Task SyncAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var user = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId, cancellationToken);
        if (user == null) return;

        var transactions = await _db.Transactions.AsNoTracking()
            .Where(t => t.UserId == userId)
            .ToListAsync(cancellationToken);

        var draft = DashboardBuilder.Build(user, transactions);
        var today = DateTime.Today;
        var weekStart = BudgetCalendar.WeekStart(today);
        var planned = SpendingAlertPlanner.Plan(new AlertPlanInput
        {
            Today = today,
            SafeDailyLimit = draft.SpendingGuidance.SafeDailyLimit,
            SpentToday = draft.SpendingGuidance.SpentToday,
            MonthlySpent = draft.MonthlyExpenses,
            MonthlyLimit = user.MonthlyBudgetLimit,
            GuaranteedSavings = draft.GuaranteedSavings.ReservedAmount,
            WeeklyAllowance = draft.WeeklyAllowance + draft.WeeklyIncome,
            WeeklySpent = draft.WeeklySpent,
            WeekKey = weekStart.ToString("yyyy-MM-dd"),
            IncludeDailyReminder = IsReminderWindow(user, DateTime.UtcNow),
            DailyReminderEnabled = user.DailyReminderEnabled,
            SmsAlertsEnabled = user.SmsAlertsEnabled,
            PushAlertsEnabled = user.PushAlertsEnabled,
            MobileNumber = user.MobileNumber
        });

        var weekToken = $":savings:{weekStart:yyyy-MM-dd}";
        var storedSavings = await _db.BudgetNotifications
            .Where(n => n.UserId == userId && n.DedupKey.Contains(weekToken))
            .ToListAsync(cancellationToken);
        var plannedByKey = planned.ToDictionary(p => p.DedupKey);
        foreach (var row in storedSavings)
        {
            if (!plannedByKey.TryGetValue(row.DedupKey, out var match))
                _db.BudgetNotifications.Remove(row);
            else if (row.Message != match.Message || row.Title != match.Title)
                row.Rewrite(match.Title, match.Message);
        }

        if (planned.Count > 0)
        {
            var keys = planned.Select(p => p.DedupKey).ToList();
            var existing = await _db.BudgetNotifications
                .Where(n => n.UserId == userId && keys.Contains(n.DedupKey))
                .Select(n => n.DedupKey)
                .ToListAsync(cancellationToken);

            foreach (var alert in planned)
            {
                if (existing.Contains(alert.DedupKey)) continue;
                _db.BudgetNotifications.Add(BudgetNotification.Create(
                    userId, alert.DedupKey, alert.Channel, alert.Category, alert.Title, alert.Message));
            }
        }

        try
        {
            await _db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            // Another run inserted the same DedupKey first.
            _db.ChangeTracker.Clear();
        }

        await _dispatcher.DispatchPendingAsync(userId, cancellationToken);
    }

    public static bool IsReminderWindow(User user, DateTime utcNow)
    {
        if (!TimeOnly.TryParse(user.DailyReminderTime, out var preferred))
            preferred = new TimeOnly(8, 0);

        var zone = ResolveZone(user.TimeZoneId);
        var local = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(utcNow, DateTimeKind.Utc), zone);
        var scheduled = local.Date + preferred.ToTimeSpan();
        return local >= scheduled && local < scheduled.AddHours(2);
    }

    public static TimeZoneInfo ResolveZone(string? timeZoneId)
    {
        var id = string.IsNullOrWhiteSpace(timeZoneId) ? "Asia/Manila" : timeZoneId;
        if (TimeZoneInfo.TryFindSystemTimeZoneById(id, out var zone))
            return zone;

        if (id == "Asia/Manila" && TimeZoneInfo.TryFindSystemTimeZoneById("Singapore Standard Time", out zone))
            return zone;

        return TimeZoneInfo.Utc;
    }
}
