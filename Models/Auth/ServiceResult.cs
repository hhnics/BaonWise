namespace BaonWise.Models.Auth;

/// <summary>Result object so services report validation problems without throwing exceptions.</summary>
public class ServiceResult<T>
{
    public const string FormKey = "form";

    public T? Value { get; private init; }
    public Dictionary<string, string> Errors { get; } = new();
    public bool Succeeded => Errors.Count == 0;

    public static ServiceResult<T> Ok(T value) => new() { Value = value };

    public static ServiceResult<T> Fail(string field, string message)
    {
        var r = new ServiceResult<T>();
        r.Errors[field] = message;
        return r;
    }

    public static ServiceResult<T> Fail(Dictionary<string, string> errors)
    {
        var r = new ServiceResult<T>();
        foreach (var kv in errors) r.Errors[kv.Key] = kv.Value;
        return r;
    }
}
