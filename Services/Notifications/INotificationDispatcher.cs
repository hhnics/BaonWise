namespace BaonWise.Services.Notifications;

public interface ISmsSender
{
    bool IsConfigured { get; }
    Task SendAsync(string toE164, string body, CancellationToken cancellationToken = default);
}

public interface IWebPushSender
{
    bool IsConfigured { get; }
    string? PublicKey { get; }
    Task SendAsync(string endpoint, string p256dh, string authKey, string title, string body, CancellationToken cancellationToken = default);
}

public interface INotificationDispatcher
{
    Task DispatchPendingAsync(Guid userId, CancellationToken cancellationToken = default);
}

public sealed class NullNotificationDispatcher : INotificationDispatcher
{
    public Task DispatchPendingAsync(Guid userId, CancellationToken cancellationToken = default) => Task.CompletedTask;
}
