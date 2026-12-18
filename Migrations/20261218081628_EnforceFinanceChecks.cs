using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BaonWise.Migrations
{
    /// <inheritdoc />
    public partial class EnforceFinanceChecks : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddCheckConstraint(
                name: "CK_Users_GuaranteedSavingsPercent_Range",
                table: "Users",
                sql: "[GuaranteedSavingsPercent] >= 0 AND [GuaranteedSavingsPercent] <= 80");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Users_MonthlyBudgetLimit_NonNegative",
                table: "Users",
                sql: "[MonthlyBudgetLimit] >= 0");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Users_WeeklyAllowance_NonNegative",
                table: "Users",
                sql: "[WeeklyAllowance] >= 0");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Transactions_Amount_Positive",
                table: "Transactions",
                sql: "[Amount] > 0");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Transactions_Kind",
                table: "Transactions",
                sql: "[Kind] IN ('income', 'expense')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_BudgetNotifications_Channel",
                table: "BudgetNotifications",
                sql: "[Channel] IN ('InApp', 'Push', 'Sms')");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Users_GuaranteedSavingsPercent_Range",
                table: "Users");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Users_MonthlyBudgetLimit_NonNegative",
                table: "Users");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Users_WeeklyAllowance_NonNegative",
                table: "Users");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Transactions_Amount_Positive",
                table: "Transactions");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Transactions_Kind",
                table: "Transactions");

            migrationBuilder.DropCheckConstraint(
                name: "CK_BudgetNotifications_Channel",
                table: "BudgetNotifications");
        }
    }
}
