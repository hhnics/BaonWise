using BaonWise.Data;
using BaonWise.Models.Entities;
using Microsoft.EntityFrameworkCore;

namespace BaonWise.Services.Notifications;

public class NotificationDispatcher : INotificationDispatcher
{
    private readonly ApplicationDbContext _db;
    private readonly ISmsSender _sms;
    private readonly IWebPushSender _push;

    public NotificationDispatcher(ApplicationDbContext db, ISmsSender sms, IWebPushSender push)
    {
        _db = db;
        _sms = sms;
        _push = push;
    }

    public async Task DispatchPendingAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var pending = await _db.BudgetNotifications
            .Where(n => n.UserId == userId
                && (n.Channel == "Sms" || n.Channel == "Push")
                && (n.DeliveryStatus == "Pending" || (n.DeliveryStatus == "Failed" && n.DeliveryAttempts < 3)))
            .ToListAsync(cancellationToken);

        if (pending.Count == 0) return;

        var user = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId, cancellationToken);
        var subscriptions = await _db.PushSubscriptions
            .Where(s => s.UserId == userId && s.ExpiredAtUtc == null)
            .ToListAsync(cancellationToken);

        foreach (var alert in pending)
        {
            alert.MarkSending();
            await _db.SaveChangesAsync(cancellationToken);

            try
            {
                if (alert.Channel == "Sms")
                    await SendSmsAsync(user, alert, cancellationToken);
                else
                    await SendPushAsync(subscriptions, alert, cancellationToken);

                alert.MarkSent();
            }
            catch (NotificationSkippedException ex)
            {
                alert.MarkSkipped(ex.Message);
            }
            catch (PushSubscriptionExpiredException)
            {
                alert.MarkSkipped("Browser subscription expired.");
            }
            catch (InvalidOperationException ex)
            {
                alert.MarkFailed(ex.Message);
            }

            await _db.SaveChangesAsync(cancellationToken);
        }
    }

    private async Task SendSmsAsync(User? user, BudgetNotification alert, CancellationToken cancellationToken)
    {
        if (user == null || !user.SmsAlertsEnabled)
            throw new NotificationSkippedException("SMS alerts are off.");

        var to = PhoneNumberFormatter.ToE164(user.MobileNumber);
        if (to == null)
            throw new InvalidOperationException("Mobile number is not a valid phone number.");

        if (!_sms.IsConfigured)
            throw new NotificationSkippedException("Twilio is not configured on the server.");

        await _sms.SendAsync(to, $"{alert.Title}. {alert.Message}", cancellationToken);
    }

    private async Task SendPushAsync(List<PushSubscription> subscriptions, BudgetNotification alert, CancellationToken cancellationToken)
    {
        if (!_push.IsConfigured)
            throw new NotificationSkippedException("Web Push is not configured on the server.");

        if (subscriptions.Count == 0)
            throw new NotificationSkippedException("No browser is subscribed to push.");

        var expired = 0;
        foreach (var subscription in subscriptions)
        {
            try
            {
                await _push.SendAsync(subscription.Endpoint, subscription.P256dh, subscription.AuthKey, alert.Title, alert.Message, cancellationToken);
            }
            catch (PushSubscriptionExpiredException)
            {
                subscription.MarkExpired();
                expired++;
            }
        }

        if (expired == subscriptions.Count)
            throw new PushSubscriptionExpiredException("Every browser subscription has expired.");
    }
}
