using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BaonWise.Migrations
{
    /// <inheritdoc />
    public partial class NotificationDeliveryAndPush : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "DailyReminderTime",
                table: "Users",
                type: "nvarchar(5)",
                maxLength: 5,
                nullable: false,
                defaultValue: "08:00");

            migrationBuilder.AddColumn<string>(
                name: "ExternalProvider",
                table: "Users",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ExternalSubject",
                table: "Users",
                type: "nvarchar(128)",
                maxLength: 128,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "TimeZoneId",
                table: "Users",
                type: "nvarchar(64)",
                maxLength: 64,
                nullable: false,
                defaultValue: "Asia/Manila");

            migrationBuilder.AddColumn<int>(
                name: "DeliveryAttempts",
                table: "BudgetNotifications",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<string>(
                name: "DeliveryError",
                table: "BudgetNotifications",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "DeliveryStatus",
                table: "BudgetNotifications",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "Stored");

            migrationBuilder.AddColumn<DateTime>(
                name: "SentAtUtc",
                table: "BudgetNotifications",
                type: "datetime2",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "PushSubscriptions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Endpoint = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    P256dh = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    AuthKey = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    ExpiredAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PushSubscriptions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PushSubscriptions_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Users_ExternalProvider_ExternalSubject",
                table: "Users",
                columns: new[] { "ExternalProvider", "ExternalSubject" },
                unique: true,
                filter: "[ExternalProvider] IS NOT NULL AND [ExternalSubject] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_BudgetNotifications_UserId_DeliveryStatus",
                table: "BudgetNotifications",
                columns: new[] { "UserId", "DeliveryStatus" });

            migrationBuilder.AddCheckConstraint(
                name: "CK_BudgetNotifications_DeliveryStatus",
                table: "BudgetNotifications",
                sql: "[DeliveryStatus] IN ('Pending', 'Sending', 'Sent', 'Failed', 'Stored', 'Skipped')");

            migrationBuilder.CreateIndex(
                name: "IX_PushSubscriptions_Endpoint",
                table: "PushSubscriptions",
                column: "Endpoint",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PushSubscriptions_UserId",
                table: "PushSubscriptions",
                column: "UserId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PushSubscriptions");

            migrationBuilder.DropIndex(
                name: "IX_Users_ExternalProvider_ExternalSubject",
                table: "Users");

            migrationBuilder.DropIndex(
                name: "IX_BudgetNotifications_UserId_DeliveryStatus",
                table: "BudgetNotifications");

            migrationBuilder.DropCheckConstraint(
                name: "CK_BudgetNotifications_DeliveryStatus",
                table: "BudgetNotifications");

            migrationBuilder.DropColumn(
                name: "DailyReminderTime",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "ExternalProvider",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "ExternalSubject",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "TimeZoneId",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "DeliveryAttempts",
                table: "BudgetNotifications");

            migrationBuilder.DropColumn(
                name: "DeliveryError",
                table: "BudgetNotifications");

            migrationBuilder.DropColumn(
                name: "DeliveryStatus",
                table: "BudgetNotifications");

            migrationBuilder.DropColumn(
                name: "SentAtUtc",
                table: "BudgetNotifications");
        }
    }
}
