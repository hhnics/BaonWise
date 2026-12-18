using System.Net.Http.Headers;
using System.Text;
using Microsoft.Extensions.Options;

namespace BaonWise.Services.Notifications;

public class TwilioSmsSender : ISmsSender
{
    private readonly TwilioSettings _settings;
    private readonly IHttpClientFactory _http;

    public TwilioSmsSender(IOptions<TwilioSettings> settings, IHttpClientFactory http)
    {
        _settings = settings.Value;
        _http = http;
    }

    public bool IsConfigured => _settings.IsConfigured;

    public async Task SendAsync(string toE164, string body, CancellationToken cancellationToken = default)
    {
        if (!IsConfigured)
            throw new InvalidOperationException("Twilio is not configured.");

        var url = $"https://api.twilio.com/2010-04-01/Accounts/{_settings.AccountSid}/Messages.json";
        var client = _http.CreateClient("twilio");
        var credentials = Convert.ToBase64String(Encoding.ASCII.GetBytes($"{_settings.AccountSid}:{_settings.AuthToken}"));
        using var request = new HttpRequestMessage(HttpMethod.Post, url);
        request.Headers.Authorization = new AuthenticationHeaderValue("Basic", credentials);
        request.Content = new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["To"] = toE164,
            ["From"] = _settings.FromNumber,
            ["Body"] = body
        });

        using var response = await client.SendAsync(request, cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            var detail = await response.Content.ReadAsStringAsync(cancellationToken);
            throw new InvalidOperationException($"Twilio returned {(int)response.StatusCode}. {Trim(detail)}");
        }
    }

    private static string Trim(string detail) => detail.Length > 160 ? detail[..160] : detail;
}
