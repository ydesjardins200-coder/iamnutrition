using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace IamNutrition.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class PremiumPrompts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "PremiumPrompts",
                table: "AspNetUsers",
                type: "boolean",
                nullable: false,
                defaultValue: true); // members already here accept them, like the new ones

            migrationBuilder.CreateTable(
                name: "PremiumPrompts",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    Key = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: false),
                    DaysShown = table.Column<int>(type: "integer", nullable: false),
                    LastShownOn = table.Column<DateOnly>(type: "date", nullable: false),
                    DismissedOn = table.Column<DateOnly>(type: "date", nullable: true),
                    ClickedOn = table.Column<DateOnly>(type: "date", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PremiumPrompts", x => new { x.UserId, x.Key });
                    table.ForeignKey(
                        name: "FK_PremiumPrompts_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "PromptSettings",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false),
                    Enabled = table.Column<bool>(type: "boolean", nullable: false),
                    GapDays = table.Column<int>(type: "integer", nullable: false),
                    PauseDays = table.Column<int>(type: "integer", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PromptSettings", x => x.Id);
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PremiumPrompts");

            migrationBuilder.DropTable(
                name: "PromptSettings");

            migrationBuilder.DropColumn(
                name: "PremiumPrompts",
                table: "AspNetUsers");
        }
    }
}
