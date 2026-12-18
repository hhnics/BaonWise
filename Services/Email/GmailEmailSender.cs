using System.Net;
using System.Net.Mail;
using Microsoft.Extensions.Options;

namespace BaonWise.Services.Email;

/// <summary>Sends mail through Gmail SMTP. The password must be a Gmail app password.</summary>
public class GmailEmailSender : IEmailSender
{
    private readonly EmailSettings _settings;

    public GmailEmailSender(IOptions<EmailSettings> settings)
    {
        _settings = settings.Value;
    }

    public bool IsConfigured => _settings.IsConfigured;

    public async Task SendAsync(string toAddress, string subject, string htmlBody)
    {
        if (!IsConfigured)
            throw new InvalidOperationException("Gmail is not configured.");

        using var message = new MailMessage
        {
            From = new MailAddress(_settings.Username, _settings.FromName),
            Subject = subject,
            Body = htmlBody,
            IsBodyHtml = true
        };
        message.To.Add(toAddress);

        using var client = new SmtpClient(_settings.Host, _settings.Port)
        {
            EnableSsl = true,
            Credentials = new NetworkCredential(_settings.Username, _settings.Password)
        };

        await client.SendMailAsync(message);
    }
}
