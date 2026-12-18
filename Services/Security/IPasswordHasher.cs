namespace BaonWise.Services.Security;

/// <summary>ABSTRACTION: callers depend on this contract, not on a specific hashing algorithm.</summary>
public interface IPasswordHasher
{
    string Hash(string password);
    bool Verify(string password, string storedHash);
}
