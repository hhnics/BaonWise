namespace BaonWise.Models.Entities;

/// <summary>
/// ABSTRACTION + INHERITANCE: a transaction is either an income or an expense.
/// The abstract members force each subclass to define its own behaviour.
/// </summary>
public abstract class Transaction : BaseEntity
{
    protected Transaction() { }

    protected Transaction(Guid userId, string description, decimal amount, string category, DateTime date, string? notes)
    {
        UserId = userId;
        Apply(description, amount, category, date, notes);
    }

    public Guid UserId { get; private set; }
    public User? User { get; private set; }

    public string Description { get; private set; } = string.Empty;
    public decimal Amount { get; private set; }
    public string Category { get; private set; } = string.Empty;
    public DateTime Date { get; private set; }
    public string? Notes { get; private set; }

    // Abstract, get-only: implemented by the subclasses (EF does not map these).
    public abstract TransactionType Type { get; }

    /// <summary>POLYMORPHISM: income is positive, expense is negative.</summary>
    public abstract decimal SignedAmount { get; }

    public void Update(string description, decimal amount, string category, DateTime date, string? notes)
    {
        Apply(description, amount, category, date, notes);
        Touch();
    }

    private void Apply(string description, decimal amount, string category, DateTime date, string? notes)
    {
        if (string.IsNullOrWhiteSpace(description)) throw new ArgumentException("Description is required.", nameof(description));
        if (amount <= 0) throw new ArgumentOutOfRangeException(nameof(amount), "Amount must be greater than zero.");

        Description = description.Trim();
        Amount = amount;
        Category = category;
        Date = date.Date;
        Notes = string.IsNullOrWhiteSpace(notes) ? null : notes.Trim();
    }

    /// <summary>Factory: picks the right subclass for the type.</summary>
    public static Transaction Create(TransactionType type, Guid userId, string description, decimal amount,
                                     string category, DateTime date, string? notes) => type switch
    {
        TransactionType.Income => new IncomeTransaction(userId, description, amount, category, date, notes),
        _ => new ExpenseTransaction(userId, description, amount, category, date, notes)
    };
}

public class IncomeTransaction : Transaction
{
    private IncomeTransaction() { }

    public IncomeTransaction(Guid userId, string description, decimal amount, string category, DateTime date, string? notes)
        : base(userId, description, amount, category, date, notes) { }

    public override TransactionType Type => TransactionType.Income;
    public override decimal SignedAmount => Amount;
}

public class ExpenseTransaction : Transaction
{
    private ExpenseTransaction() { }

    public ExpenseTransaction(Guid userId, string description, decimal amount, string category, DateTime date, string? notes)
        : base(userId, description, amount, category, date, notes) { }

    public override TransactionType Type => TransactionType.Expense;
    public override decimal SignedAmount => -Amount;
}
