using BaonWise.Services.Notifications;
using Microsoft.Extensions.Options;

namespace BaonWise.Services.Notifications;

public class DailyReminderWorker : BackgroundService
{
    private readonly IServiceScopeFactory _scopes;
    private readonly ILogger<DailyReminderWorker> _logger;
    private readonly ReminderSettings _settings;

    public DailyReminderWorker(IServiceScopeFactory scopes, IOptions<ReminderSettings> settings, ILogger<DailyReminderWorker> logger)
    {
        _scopes = scopes;
        _logger = logger;
        _settings = settings.Value;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var seconds = _settings.PollIntervalSeconds;
        if (seconds < 30) seconds = 30;
        if (seconds > 3600) seconds = 3600;

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                using var scope = _scopes.CreateScope();
                var monitor = scope.ServiceProvider.GetRequiredService<IBudgetMonitor>();
                await monitor.SyncAllAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Daily reminder scan failed.");
            }

            try
            {
                await Task.Delay(TimeSpan.FromSeconds(seconds), stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
        }
    }
}
