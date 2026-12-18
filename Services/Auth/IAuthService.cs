using BaonWise.Models.Auth;
using BaonWise.Models.Entities;

namespace BaonWise.Services.Auth;

public interface IAuthService
{
    Task<ServiceResult<User>> RegisterAsync(RegisterRequest request);
    Task<ServiceResult<User>> LoginAsync(LoginRequest request);
    Task<ServiceResult<User>> UpdateProfileAsync(Guid userId, UpdateProfileRequest request);
    Task<ServiceResult<User>> DeleteAccountAsync(Guid userId);
    Task<string?> CreatePasswordResetTokenAsync(string email);
    Task<ServiceResult<User>> ResetPasswordAsync(string email, string token, string newPassword);
    Task<ServiceResult<User>> SignInWithGoogleAsync(string subject, string email, string firstName, string lastName);
}
