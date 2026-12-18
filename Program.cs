using System.Threading.RateLimiting;
using BaonWise.Data;
using BaonWise.Services.Auth;
using BaonWise.Services.Email;
using BaonWise.Services.Finance;
using BaonWise.Services.Notifications;
using BaonWise.Services.Security;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllersWithViews();

// SQL Server Express. In SSMS connect to localhost\SQLEXPRESS and open database BaonWise.
builder.Services.AddDbContext<ApplicationDbContext>(options =>
    options.UseSqlServer(builder.Configuration.GetConnectionString("DefaultConnection")
                          ?? "Server=localhost\\SQLEXPRESS;Database=BaonWise;Trusted_Connection=True;TrustServerCertificate=True;MultipleActiveResultSets=true"));

// ---- Authentication (cookie based). Google is added only when credentials are configured. ----
var authBuilder = builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme)
    .AddCookie(options =>
    {
        options.LoginPath = "/Home/Login";
        options.AccessDeniedPath = "/Home/Login";
        options.Cookie.Name = "BaonWise.Auth";
        options.Cookie.HttpOnly = true;
        options.Cookie.SameSite = SameSiteMode.Lax;
        options.Cookie.SecurePolicy = builder.Environment.IsDevelopment()
            ? CookieSecurePolicy.SameAsRequest
            : CookieSecurePolicy.Always;
        options.SlidingExpiration = true;
    })
    .AddCookie(ExternalAuth.Scheme, options =>
    {
        options.Cookie.Name = "BaonWise.External";
        options.Cookie.HttpOnly = true;
        options.Cookie.SameSite = SameSiteMode.Lax;
        options.ExpireTimeSpan = TimeSpan.FromMinutes(10);
    });

var googleClientId = builder.Configuration["Authentication:Google:ClientId"];
var googleClientSecret = builder.Configuration["Authentication:Google:ClientSecret"];
if (!string.IsNullOrWhiteSpace(googleClientId) && !string.IsNullOrWhiteSpace(googleClientSecret))
{
    authBuilder.AddGoogle(options =>
    {
        options.ClientId = googleClientId;
        options.ClientSecret = googleClientSecret;
        options.SignInScheme = ExternalAuth.Scheme;
        options.CallbackPath = "/signin-google";
    });
}

builder.Services.AddAuthorization();
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("auth", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            httpContext.Connection.RemoteIpAddress?.ToString() ?? "local",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 12,
                Window = TimeSpan.FromMinutes(15),
                QueueLimit = 0
            }));
    options.OnRejected = async (context, token) =>
    {
        context.HttpContext.Response.ContentType = "application/json";
        await context.HttpContext.Response.WriteAsJsonAsync(new
        {
            success = false,
            message = "Too many attempts. Please wait a few minutes and try again."
        }, token);
    };
});

// fetch() sends the antiforgery token in this header (see wwwroot/js/baonwise-auth.js)
builder.Services.AddAntiforgery(options => options.HeaderName = "RequestVerificationToken");

// ---- Dependency injection: program against interfaces ----
builder.Services.Configure<EmailSettings>(builder.Configuration.GetSection("Email"));
builder.Services.Configure<GoogleAuthSettings>(builder.Configuration.GetSection("Authentication:Google"));
builder.Services.Configure<TwilioSettings>(builder.Configuration.GetSection("Twilio"));
builder.Services.Configure<WebPushSettings>(builder.Configuration.GetSection("WebPush"));
builder.Services.Configure<ReminderSettings>(builder.Configuration.GetSection("Reminders"));
builder.Services.AddHttpClient("twilio");
builder.Services.AddSingleton<IEmailSender, GmailEmailSender>();
builder.Services.AddSingleton<ISmsSender, TwilioSmsSender>();
builder.Services.AddSingleton<IWebPushSender, WebPushSender>();
builder.Services.AddSingleton<IPasswordHasher, Pbkdf2PasswordHasher>();
builder.Services.AddScoped<INotificationDispatcher, NotificationDispatcher>();
builder.Services.AddScoped<IBudgetMonitor, BudgetMonitor>();
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<IFinanceService, EfFinanceService>();
builder.Services.AddHostedService<DailyReminderWorker>();

var app = builder.Build();

// Apply any pending migrations on startup (creates the database on first run).
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
    if (db.Database.GetMigrations().Any())
        db.Database.Migrate();        // normal path once you have run: dotnet ef migrations add InitialCreate
    else
        db.Database.EnsureCreated();  // fallback so the app still runs before any migration exists
}

if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler("/Home/Error");
    app.UseHsts();
    app.UseHttpsRedirection();
}
app.UseStaticFiles();

app.UseRouting();

app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();

app.MapControllerRoute(
    name: "default",
    pattern: "{controller=Home}/{action=Index}/{id?}");

app.Run();
