namespace BaonWise.Services.Finance;

public static class CategoryIcons
{
    public static string For(string category) => category switch
    {
        "Food & Baon" => "utensils",
        "Transportation" => "bus",
        "School Supplies" => "book-open",
        "Snacks & Coffee" => "coffee",
        "Utilities & Load" => "smartphone",
        "Housing & Dorm" => "home",
        "Allowance" => "wallet",
        "Side Hustle" => "laptop",
        _ => "receipt"
    };

    public static string SymbolFor(string currencyCode) => currencyCode switch
    {
        "USD" => "$",
        "EUR" => "€",
        "GBP" => "£",
        "JPY" => "¥",
        "CAD" => "C$",
        "AUD" => "A$",
        _ => "₱"
    };
}
