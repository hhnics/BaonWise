using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BaonWise.Migrations
{
    /// <inheritdoc />
    public partial class YearlyBudgetLimit : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "YearlyBudgetLimit",
                table: "Users",
                type: "decimal(18,2)",
                precision: 18,
                scale: 2,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddCheckConstraint(
                name: "CK_Users_YearlyBudgetLimit_NonNegative",
                table: "Users",
                sql: "[YearlyBudgetLimit] >= 0");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Users_YearlyBudgetLimit_NonNegative",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "YearlyBudgetLimit",
                table: "Users");
        }
    }
}
