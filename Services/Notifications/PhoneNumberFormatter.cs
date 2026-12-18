namespace BaonWise.Services.Notifications;

/// <summary>Turns a typed mobile number into E.164. Philippine mobiles starting with 09 become +63.</summary>
public static class PhoneNumberFormatter
{
    public static string? ToE164(string? raw)
    {
        var trimmed = (raw ?? string.Empty).Trim();
        if (trimmed.Length == 0) return null;

        var digits = new string(trimmed.Where(char.IsDigit).ToArray());
        if (digits.Length < 10 || digits.Length > 15) return null;

        if (digits.StartsWith('0') && digits.Length == 11)
            return "+63" + digits[1..];

        if (trimmed.StartsWith('+'))
            return "+" + digits;

        if (digits.StartsWith("63") && digits.Length == 12)
            return "+" + digits;

        return "+" + digits;
    }
}
