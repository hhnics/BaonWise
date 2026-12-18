using System.Text.Json;
using Microsoft.Extensions.Options;
using WebPush;

namespace BaonWise.Services.Notifications;

public class WebPushSender : IWebPushSender
{
    private readonly WebPushSettings _settings;

    public WebPushSender(IOptions<WebPushSettings> settings) => _settings = settings.Value;

    public bool IsConfigured => _settings.IsConfigured;
    public string? PublicKey => _settings.IsConfigured ? _settings.PublicKey : null;

    public async Task SendAsync(string endpoint, string p256dh, string authKey, string title, string body, CancellationToken cancellationToken = default)
    {
        if (!IsConfigured)
            throw new InvalidOperationException("Web Push is not configured.");

        var client = new WebPushClient();
        var subscription = new PushSubscription(endpoint, p256dh, authKey);
        var vapid = new VapidDetails(_settings.Subject, _settings.PublicKey, _settings.PrivateKey);
        var payload = JsonSerializer.Serialize(new PushMessage(title, body));
        try
        {
            await client.SendNotificationAsync(subscription, payload, vapid, cancellationToken);
        }
        catch (WebPushException ex) when (ex.StatusCode is System.Net.HttpStatusCode.Gone or System.Net.HttpStatusCode.NotFound)
        {
            throw new PushSubscriptionExpiredException(ex.Message);
        }
    }

    private sealed class PushMessage
    {
        public PushMessage(string title, string body)
        {
            Title = title;
            Body = body;
        }

        public string Title { get; }
        public string Body { get; }
    }
}

public class PushSubscriptionExpiredException : InvalidOperationException
{
    public PushSubscriptionExpiredException(string message) : base(message) { }
}

public class NotificationSkippedException : InvalidOperationException
{
    public NotificationSkippedException(string message) : base(message) { }
}
