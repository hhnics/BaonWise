namespace BaonWise.Services.Notifications;

public class WebPushSettings
{
    public string Subject { get; set; } = "mailto:admin@baonwise.local";
    public string PublicKey { get; set; } = string.Empty;
    public string PrivateKey { get; set; } = string.Empty;

    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(PublicKey) && !string.IsNullOrWhiteSpace(PrivateKey);
}

public class ReminderSettings
{
    public int PollIntervalSeconds { get; set; } = 60;
}
