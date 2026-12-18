using BaonWise.Models.ViewModels;

namespace BaonWise.Services;

/// <summary>
/// Abstraction for student financial data so mock data can be swapped for EF Core / database services.
/// </summary>
public interface IMockFinanceService
{
    DashboardViewModel GetDashboardViewModel();
    ModulePreviewViewModel GetModulePreview(string moduleName);
    IReadOnlyList<TransactionItemViewModel> GetAllTransactions();
    TransactionItemViewModel AddMockTransaction(AddTransactionInputModel input);
}
