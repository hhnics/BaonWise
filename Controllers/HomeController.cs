using System.Diagnostics;
using BaonWise.Extensions;
using BaonWise.Models;
using BaonWise.Models.ViewModels;
using BaonWise.Services.Auth;
using BaonWise.Services.Finance;
using BaonWise.Services.Notifications;
using Microsoft.Extensions.Options;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BaonWise.Controllers;

[Authorize]
public class HomeController : Controller
{
    private readonly IFinanceService _financeService;
    private readonly IWebPushSender _push;
    private readonly GoogleAuthSettings _google;

    public HomeController(IFinanceService financeService, IWebPushSender push, IOptions<GoogleAuthSettings> google)
    {
        _financeService = financeService;
        _push = push;
        _google = google.Value;
    }

    private Guid CurrentUserId => User.GetUserId();

    public async Task<IActionResult> Index()
    {
        ViewData["ActiveNav"] = "Home";
        ViewData["Breadcrumb"] = "Home";
        return await DashboardPage();
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> AddTransaction([FromBody] AddTransactionInputModel input)
    {
        if (!ModelState.IsValid)
            return BadRequest(new { success = false, message = "Please complete all required fields with valid values." });

        var created = await _financeService.AddTransactionAsync(CurrentUserId, input);
        var dashboard = await _financeService.GetDashboardAsync(CurrentUserId);
        return Ok(new { success = true, transaction = created, dashboard });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> UpdateTransaction(Guid id, [FromBody] AddTransactionInputModel input)
    {
        if (!ModelState.IsValid)
            return BadRequest(new { success = false, message = "Please complete all required fields with valid values." });

        var updated = await _financeService.UpdateTransactionAsync(CurrentUserId, id, input);
        if (updated == null) return NotFound(new { success = false, message = "Transaction not found." });

        var dashboard = await _financeService.GetDashboardAsync(CurrentUserId);
        return Ok(new { success = true, transaction = updated, dashboard });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> DeleteTransaction(Guid id)
    {
        var deleted = await _financeService.DeleteTransactionAsync(CurrentUserId, id);
        if (!deleted) return NotFound(new { success = false, message = "Transaction not found." });

        var dashboard = await _financeService.GetDashboardAsync(CurrentUserId);
        return Ok(new { success = true, dashboard });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> ClearRecords()
    {
        await _financeService.ClearRecordsAsync(CurrentUserId);
        return Ok(new { success = true });
    }

    public async Task<IActionResult> WeeklyBudget()
    {
        ViewData["ActiveNav"] = "WeeklyBudget";
        ViewData["Breadcrumb"] = "Budget Plan";
        return await DashboardPage();
    }

    public async Task<IActionResult> Transactions()
    {
        ViewData["ActiveNav"] = "Transactions";
        ViewData["Breadcrumb"] = "Transactions";
        return await DashboardPage();
    }

    public async Task<IActionResult> BudgetsGoals()
    {
        ViewData["ActiveNav"] = "BudgetsGoals";
        ViewData["Breadcrumb"] = "Budgets & Goals";
        return await DashboardPage();
    }

    public async Task<IActionResult> Analytics()
    {
        ViewData["ActiveNav"] = "Analytics";
        ViewData["Breadcrumb"] = "Analytics";
        return await DashboardPage();
    }

    public async Task<IActionResult> Settings()
    {
        ViewData["ActiveNav"] = "Settings";
        ViewData["Breadcrumb"] = "Settings";
        return await DashboardPage();
    }

    [AllowAnonymous]
    public async Task<IActionResult> Login()
    {
        if (User.Identity?.IsAuthenticated == true)
        {
            await HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
            return RedirectToAction(nameof(Login));
        }

        ViewData["GoogleAuthEnabled"] = _google.IsConfigured;
        ViewData["ActiveNav"] = "Login";
        ViewData["Breadcrumb"] = "Log In";
        return View();
    }

    [AllowAnonymous]
    public async Task<IActionResult> Register()
    {
        // Create Account is the first-time visitor flow. Drop any existing
        // sign-in and come back so the form token belongs to a new user.
        if (User.Identity?.IsAuthenticated == true)
        {
            await HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
            return RedirectToAction(nameof(Register));
        }

        ViewData["ActiveNav"] = "Register";
        ViewData["Breadcrumb"] = "Create Account";
        return View();
    }

    [AllowAnonymous]
    public IActionResult ResetPassword()
    {
        ViewData["Title"] = "Reset Password";
        return View();
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> AddTransactionForm(AddTransactionInputModel input)
    {
        if (!ModelState.IsValid)
        {
            TempData["FormError"] = "Please complete the description, amount, category, and date.";
            return RedirectToAction(nameof(Transactions));
        }

        await _financeService.AddTransactionAsync(CurrentUserId, input);
        TempData["FormSuccess"] = "Transaction saved.";
        return RedirectToAction(nameof(Transactions));
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> SaveWeeklyBudget([FromBody] SaveWeeklyBudgetInput input)
    {
        if (!ModelState.IsValid)
            return BadRequest(new { success = false, message = "Enter a valid weekly, monthly, and yearly budget." });

        await _financeService.UpdateBudgetAsync(CurrentUserId, input.WeeklyAllowance, input.MonthlyBudgetLimit, input.YearlyBudgetLimit, input.SchoolDays);
        return Ok(new { success = true });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> SaveGuaranteedSavings([FromBody] SaveGuaranteedSavingsInput input)
    {
        if (!ModelState.IsValid)
            return BadRequest(new { success = false, message = "Guaranteed savings must be from 0 to 80 percent." });

        await _financeService.SetGuaranteedSavingsAsync(CurrentUserId, input.Percent);
        return Ok(new { success = true });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> SaveAlertSettings([FromBody] SaveAlertSettingsInput input)
    {
        if (!ModelState.IsValid)
            return BadRequest(new { success = false, message = "Check the mobile number and alert choices." });

        try
        {
            await _financeService.SetAlertPreferencesAsync(
                CurrentUserId, input.MobileNumber, input.DailyReminderEnabled, input.SmsAlertsEnabled, input.PushAlertsEnabled,
                input.TimeZoneId, input.DailyReminderTime);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { success = false, message = ex.Message });
        }

        return Ok(new { success = true });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> MarkNotificationRead(Guid id)
    {
        await _financeService.MarkNotificationReadAsync(CurrentUserId, id);
        return Ok(new { success = true });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> DeleteNotification(Guid id)
    {
        await _financeService.DeleteNotificationAsync(CurrentUserId, id);
        return Ok(new { success = true });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> MarkAllNotificationsRead()
    {
        await _financeService.MarkAllNotificationsReadAsync(CurrentUserId);
        return Ok(new { success = true });
    }

    [HttpGet]
    public IActionResult PushPublicKey()
    {
        return Ok(new { configured = _push.IsConfigured, publicKey = _push.PublicKey });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> PushSubscribe([FromBody] PushSubscribeInput input)
    {
        if (!ModelState.IsValid)
            return BadRequest(new { success = false, message = "The browser subscription was incomplete." });

        try
        {
            await _financeService.SavePushSubscriptionAsync(CurrentUserId, input.Endpoint, input.P256dh, input.Auth);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { success = false, message = ex.Message });
        }

        return Ok(new { success = true });
    }

    private async Task<IActionResult> DashboardPage()
    {
        var dashboard = await _financeService.GetDashboardAsync(CurrentUserId);
        if (dashboard == null)
        {
            await HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
            return RedirectToAction(nameof(Login));
        }

        return View(dashboard);
    }

    [AllowAnonymous]
    [ResponseCache(Duration = 0, Location = ResponseCacheLocation.None, NoStore = true)]
    public IActionResult Error()
    {
        return View(new ErrorViewModel { RequestId = Activity.Current?.Id ?? HttpContext.TraceIdentifier });
    }
}
