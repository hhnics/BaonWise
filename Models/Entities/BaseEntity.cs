namespace BaonWise.Models.Entities;

/// <summary>
/// INHERITANCE + ABSTRACTION: every database entity shares an Id and audit timestamps.
/// It is abstract, so it can never be created on its own.
/// </summary>
public abstract class BaseEntity
{
    public Guid Id { get; protected set; } = Guid.NewGuid();
    public DateTime CreatedAtUtc { get; private set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; private set; } = DateTime.UtcNow;

    /// <summary>Called by ApplicationDbContext whenever the entity is modified.</summary>
    public void Touch() => UpdatedAtUtc = DateTime.UtcNow;
}
