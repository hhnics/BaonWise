namespace BaonWise.Models.Entities;

/// <summary>One browser Web Push subscription for a signed-in user.</summary>
public class PushSubscription : BaseEntity
{
    private PushSubscription() { }

    public Guid UserId { get; private set; }
    public User? User { get; private set; }
    public string Endpoint { get; private set; } = string.Empty;
    public string P256dh { get; private set; } = string.Empty;
    public string AuthKey { get; private set; } = string.Empty;
    public DateTime? ExpiredAtUtc { get; private set; }

    public static PushSubscription Create(Guid userId, string endpoint, string p256dh, string authKey)
    {
        return new PushSubscription
        {
            UserId = userId,
            Endpoint = endpoint.Trim(),
            P256dh = p256dh.Trim(),
            AuthKey = authKey.Trim()
        };
    }

    public void RefreshKeys(string p256dh, string authKey)
    {
        P256dh = p256dh.Trim();
        AuthKey = authKey.Trim();
        ExpiredAtUtc = null;
    }

    public void MarkExpired() => ExpiredAtUtc = DateTime.UtcNow;
}
