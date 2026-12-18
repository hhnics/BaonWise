using System.Security.Claims;
using BaonWise.Extensions;
using BaonWise.Models.Auth;
using BaonWise.Models.Entities;
using BaonWise.Services.Auth;
using BaonWise.Services.Email;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authentication.Google;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Options;

namespace BaonWise.Controllers;

/// <summary>JSON endpoints used by the Login / Register pages (fetch + antiforgery header).</summary>
[AutoValidateAntiforgeryToken]
[EnableRateLimiting("auth")]
public class AuthController : Controller
{
    private readonly IAuthService _auth;
    private readonly IAntiforgery _antiforgery;
    private readonly IEmailSender _email;
    private readonly GoogleAuthSettings _google;

    public AuthController(IAuthService auth, IAntiforgery antiforgery, IEmailSender email, IOptions<GoogleAuthSettings> google)
    {
        _auth = auth;
        _antiforgery = antiforgery;
        _email = email;
        _google = google.Value;
    }

    [HttpPost, AllowAnonymous]
    public async Task<IActionResult> Register([FromBody] RegisterRequest request)
    {
        if (!ModelState.IsValid)
            return BadRequest(new { success = false, message = "Check your name, email, and password." });

        var result = await _auth.RegisterAsync(request);
        if (!result.Succeeded) return BadRequest(Failure(result));

        // Sign in right away so the onboarding step (profile setup) is authenticated.
        var principal = await SignInAsync(result.Value!, rememberMe: true);
        HttpContext.User = principal;
        var csrf = _antiforgery.GetAndStoreTokens(HttpContext).RequestToken;
        return Ok(new { success = true, firstName = result.Value!.FirstName, csrfToken = csrf });
    }

    [HttpPost, AllowAnonymous]
    public async Task<IActionResult> Login([FromBody] LoginRequest request)
    {
        if (!ModelState.IsValid)
            return BadRequest(new { success = false, message = "Enter your email and password." });

        var result = await _auth.LoginAsync(request);
        if (!result.Succeeded) return BadRequest(Failure(result));

        await SignInAsync(result.Value!, request.RememberMe);
        return Ok(new { success = true, redirectUrl = Url.Action("Index", "Home") });
    }

    [HttpPost, AllowAnonymous]
    public async Task<IActionResult> ForgotPassword([FromBody] ForgotPasswordRequest request)
    {
        var email = (request.Email ?? string.Empty).Trim();
        if (email.Length == 0 || !email.Contains('@'))
            return BadRequest(new { success = false, message = "Enter the email on your BaonWise account." });

        var token = await _auth.CreatePasswordResetTokenAsync(email);
        if (token == null)
            return BadRequest(new { success = false, message = "We couldn't find a BaonWise account with that email." });

        var link = Url.Action("ResetPassword", "Home", new { email, token }, Request.Scheme)!;

        if (!_email.IsConfigured)
        {
            return Ok(new
            {
                success = true,
                resetUrl = link,
                message = "Email isn't set up on this server yet. Use the link below to choose a new password. It expires in 30 minutes."
            });
        }

        var body = $"""
            <p>Hello,</p>
            <p>A password reset was requested for your BaonWise account.</p>
            <p><a href="{link}">Choose a new password</a></p>
            <p>This link expires in 30 minutes. If you did not ask for this, you can ignore the email.</p>
            """;
        try
        {
            await _email.SendAsync(email, "Reset your BaonWise password", body);
        }
        catch (Exception)
        {
            return Ok(new
            {
                success = true,
                resetUrl = link,
                message = "The reset email could not be sent. Use the link below to choose a new password. It expires in 30 minutes."
            });
        }

        return Ok(new { success = true, message = "Check your inbox for a link to choose a new password. It expires in 30 minutes." });
    }

    [HttpPost, AllowAnonymous]
    public async Task<IActionResult> ResetPassword([FromBody] ResetPasswordRequest request)
    {
        if (!ModelState.IsValid)
            return BadRequest(new { success = false, message = "Use at least 8 characters, with a letter and a number, and make the passwords match." });

        var result = await _auth.ResetPasswordAsync(request.Email, request.Token, request.Password);
        if (!result.Succeeded) return BadRequest(Failure(result));

        return Ok(new { success = true, redirectUrl = Url.Action("Login", "Home") });
    }

    [HttpGet, AllowAnonymous]
    [IgnoreAntiforgeryToken]
    public IActionResult GoogleLogin()
    {
        if (!_google.IsConfigured)
        {
            TempData["FormError"] = "Google sign-in is not configured on this server yet.";
            return RedirectToAction("Login", "Home");
        }

        var properties = new AuthenticationProperties { RedirectUri = Url.Action(nameof(GoogleCallback)) };
        return Challenge(properties, GoogleDefaults.AuthenticationScheme);
    }

    [HttpGet, AllowAnonymous]
    [IgnoreAntiforgeryToken]
    public async Task<IActionResult> GoogleCallback()
    {
        var info = await HttpContext.AuthenticateAsync(ExternalAuth.Scheme);
        var principal = info.Principal;
        if (principal == null)
        {
            TempData["FormError"] = "Google sign-in was cancelled.";
            return RedirectToAction("Login", "Home");
        }

        var email = principal.FindFirst(ClaimTypes.Email)?.Value;
        var subject = principal.FindFirst(ClaimTypes.NameIdentifier)?.Value ?? string.Empty;
        var given = principal.FindFirst(ClaimTypes.GivenName)?.Value ?? principal.Identity?.Name ?? "Student";
        var family = principal.FindFirst(ClaimTypes.Surname)?.Value ?? "User";
        await HttpContext.SignOutAsync(ExternalAuth.Scheme);

        var result = await _auth.SignInWithGoogleAsync(subject, email ?? string.Empty, given, family);
        if (!result.Succeeded || result.Value == null)
        {
            TempData["FormError"] = result.Errors.TryGetValue(ServiceResult<User>.FormKey, out var message)
                ? message
                : "Could not open a BaonWise account for that Google user.";
            return RedirectToAction("Login", "Home");
        }

        await SignInAsync(result.Value, rememberMe: true);
        return RedirectToAction("Index", "Home");
    }

    [HttpPost, Authorize]
    public async Task<IActionResult> Logout()
    {
        await HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
        var acceptsJson = Request.Headers.Accept.Any(value =>
            value != null && value.Contains("application/json", StringComparison.OrdinalIgnoreCase));
        if (acceptsJson || (Request.ContentType?.Contains("application/json", StringComparison.OrdinalIgnoreCase) ?? false))
            return Ok(new { success = true, redirectUrl = Url.Action("Login", "Home") });

        return RedirectToAction("Login", "Home");
    }

    [HttpPost, Authorize]
    public async Task<IActionResult> UpdateProfile([FromBody] UpdateProfileRequest request)
    {
        var result = await _auth.UpdateProfileAsync(User.GetUserId(), request);
        if (!result.Succeeded) return BadRequest(Failure(result));

        // Refresh the cookie so the display name stays current.
        await SignInAsync(result.Value!, rememberMe: true);
        return Ok(new { success = true, redirectUrl = Url.Action("Index", "Home") });
    }

    [HttpPost, Authorize]
    public async Task<IActionResult> DeleteAccount()
    {
        var result = await _auth.DeleteAccountAsync(User.GetUserId());
        if (!result.Succeeded) return BadRequest(Failure(result));
        await HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
        return Ok(new { success = true, redirectUrl = Url.Action("Login", "Home") });
    }

    private async Task<ClaimsPrincipal> SignInAsync(User user, bool rememberMe)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(ClaimTypes.Email, user.Email),
            new(ClaimTypes.Name, user.FullName)
        };
        var principal = new ClaimsPrincipal(new ClaimsIdentity(claims, CookieAuthenticationDefaults.AuthenticationScheme));

        await HttpContext.SignInAsync(
            CookieAuthenticationDefaults.AuthenticationScheme,
            principal,
            new AuthenticationProperties
            {
                IsPersistent = rememberMe,
                ExpiresUtc = DateTimeOffset.UtcNow.AddDays(rememberMe ? 14 : 1)
            });

        return principal;
    }

    private static object Failure(ServiceResult<User> result) => new
    {
        success = false,
        message = result.Errors.TryGetValue(ServiceResult<User>.FormKey, out var m) ? m : "Please fix the highlighted fields.",
        errors = result.Errors
    };
}
