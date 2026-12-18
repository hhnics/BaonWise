using BaonWise.Data;
using BaonWise.Models.Entities;
using BaonWise.Models.ViewModels;
using BaonWise.Services.Notifications;
using Microsoft.EntityFrameworkCore;

namespace BaonWise.Services.Finance;

public class EfFinanceService : IFinanceService
{
    private readonly ApplicationDbContext _db;
    private readonly IBudgetMonitor _monitor;

    public EfFinanceService(ApplicationDbContext db, IBudgetMonitor monitor)
    {
        _db = db;
        _monitor = monitor;
    }

    public async Task<DashboardViewModel?> GetDashboardAsync(Guid userId)
    {
        var user = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId);
        if (user == null) return null;

        await _monitor.SyncAsync(userId);

        var transactions = await _db.Transactions.AsNoTracking()
            .Where(t => t.UserId == userId)
            .ToListAsync();

        var notifications = await _db.BudgetNotifications.AsNoTracking()
            .Where(n => n.UserId == userId)
            .OrderByDescending(n => n.CreatedAtUtc)
            .Take(12)
            .ToListAsync();

        return DashboardBuilder.Build(user, transactions, notifications);
    }

    public async Task UpdateBudgetAsync(Guid userId, decimal weeklyAllowance, decimal monthlyBudgetLimit, decimal yearlyBudgetLimit, IReadOnlyList<int> schoolDays)
    {
        var user = await _db.Users.FirstAsync(u => u.Id == userId);
        user.UpdateBudget(weeklyAllowance, monthlyBudgetLimit, yearlyBudgetLimit, schoolDays);
        await _db.SaveChangesAsync();
    }

    public async Task SetGuaranteedSavingsAsync(Guid userId, decimal percent)
    {
        var user = await _db.Users.FirstAsync(u => u.Id == userId);
        user.SetGuaranteedSavingsPercent(percent);
        await _db.SaveChangesAsync();
    }

    public async Task SetAlertPreferencesAsync(Guid userId, string? mobileNumber, bool dailyReminder, bool smsAlerts, bool pushAlerts, string? timeZoneId, string? dailyReminderTime)
    {
        var user = await _db.Users.FirstAsync(u => u.Id == userId);
        user.SetMobileNumber(mobileNumber);
        if (smsAlerts && string.IsNullOrWhiteSpace(user.MobileNumber))
            throw new InvalidOperationException("Add a mobile number before turning on SMS alerts.");
        if (smsAlerts && PhoneNumberFormatter.ToE164(user.MobileNumber) == null)
            throw new InvalidOperationException("Enter a mobile number like 09XXXXXXXXX or +639XXXXXXXXX.");

        var zone = string.IsNullOrWhiteSpace(timeZoneId) ? user.TimeZoneId : timeZoneId.Trim();
        if (zone is not ("Asia/Manila" or "UTC"))
            throw new InvalidOperationException("Choose Asia/Manila or UTC.");

        var clock = string.IsNullOrWhiteSpace(dailyReminderTime) ? user.DailyReminderTime : dailyReminderTime.Trim();
        if (!TimeOnly.TryParse(clock, out var parsed))
            throw new InvalidOperationException("Choose a reminder time.");

        user.SetAlertPreferences(dailyReminder, smsAlerts, pushAlerts);
        user.SetReminderSchedule(zone, parsed.ToString("HH:mm"));
        await _db.SaveChangesAsync();
    }

    public async Task<bool> MarkNotificationReadAsync(Guid userId, Guid notificationId)
    {
        var row = await _db.BudgetNotifications.FirstOrDefaultAsync(n => n.Id == notificationId && n.UserId == userId);
        if (row == null) return false;
        row.MarkRead();
        await _db.SaveChangesAsync();
        return true;
    }

    public async Task MarkAllNotificationsReadAsync(Guid userId)
    {
        var rows = await _db.BudgetNotifications.Where(n => n.UserId == userId && !n.IsRead).ToListAsync();
        foreach (var row in rows) row.MarkRead();
        await _db.SaveChangesAsync();
    }

    public async Task SavePushSubscriptionAsync(Guid userId, string endpoint, string p256dh, string authKey)
    {
        var existing = await _db.PushSubscriptions.FirstOrDefaultAsync(s => s.Endpoint == endpoint);
        if (existing != null && existing.UserId != userId)
            throw new InvalidOperationException("This browser is already registered to another account.");

        if (existing == null)
            _db.PushSubscriptions.Add(PushSubscription.Create(userId, endpoint, p256dh, authKey));
        else
            existing.RefreshKeys(p256dh, authKey);

        await _db.SaveChangesAsync();
    }

    public async Task<bool> DeleteNotificationAsync(Guid userId, Guid notificationId)
    {
        var row = await _db.BudgetNotifications.FirstOrDefaultAsync(n => n.Id == notificationId && n.UserId == userId);
        if (row == null) return false;
        _db.BudgetNotifications.Remove(row);
        await _db.SaveChangesAsync();
        return true;
    }

    public async Task<TransactionItemViewModel> AddTransactionAsync(Guid userId, AddTransactionInputModel input)
    {
        var transaction = Transaction.Create(ParseType(input.Type), userId, input.Description,
            input.Amount, input.Category, input.Date, input.Notes);

        _db.Transactions.Add(transaction);
        await _db.SaveChangesAsync();
        return DashboardBuilder.ToViewModel(transaction);
    }

    public async Task<TransactionItemViewModel?> UpdateTransactionAsync(Guid userId, Guid transactionId, AddTransactionInputModel input)
    {
        var existing = await _db.Transactions.FirstOrDefaultAsync(t => t.Id == transactionId && t.UserId == userId);
        if (existing == null) return null;

        var newType = ParseType(input.Type);
        if (existing.Type == newType)
        {
            existing.Update(input.Description, input.Amount, input.Category, input.Date, input.Notes);
            await _db.SaveChangesAsync();
            return DashboardBuilder.ToViewModel(existing);
        }

        var replacement = Transaction.Create(newType, userId, input.Description, input.Amount,
            input.Category, input.Date, input.Notes);
        _db.Transactions.Remove(existing);
        _db.Transactions.Add(replacement);
        await _db.SaveChangesAsync();
        return DashboardBuilder.ToViewModel(replacement);
    }

    public async Task<bool> DeleteTransactionAsync(Guid userId, Guid transactionId)
    {
        var existing = await _db.Transactions.FirstOrDefaultAsync(t => t.Id == transactionId && t.UserId == userId);
        if (existing == null) return false;

        _db.Transactions.Remove(existing);
        await _db.SaveChangesAsync();
        return true;
    }

    public async Task ClearRecordsAsync(Guid userId)
    {
        var transactions = await _db.Transactions.Where(t => t.UserId == userId).ToListAsync();
        _db.Transactions.RemoveRange(transactions);

        var notifications = await _db.BudgetNotifications.Where(n => n.UserId == userId).ToListAsync();
        _db.BudgetNotifications.RemoveRange(notifications);

        var user = await _db.Users.FirstAsync(u => u.Id == userId);
        user.UpdateBudget(0, 0, 0, user.SchoolDays);
        user.SetGuaranteedSavingsPercent(0);
        await _db.SaveChangesAsync();
    }

    private static TransactionType ParseType(string type) =>
        string.Equals(type, "income", StringComparison.OrdinalIgnoreCase) ? TransactionType.Income : TransactionType.Expense;
}
