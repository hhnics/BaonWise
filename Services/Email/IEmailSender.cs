namespace BaonWise.Services.Email;

public interface IEmailSender
{
    bool IsConfigured { get; }
    Task SendAsync(string toAddress, string subject, string htmlBody);
}
