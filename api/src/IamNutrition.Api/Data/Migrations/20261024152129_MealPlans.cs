using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace IamNutrition.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class MealPlans : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_MealPlanItems_MealPlanId",
                table: "MealPlanItems");

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "UpdatedAt",
                table: "MealPlans",
                type: "timestamp with time zone",
                nullable: false,
                defaultValue: new DateTimeOffset(new DateTime(1, 1, 1, 0, 0, 0, 0, DateTimeKind.Unspecified), new TimeSpan(0, 0, 0, 0, 0)));

            migrationBuilder.CreateIndex(
                name: "IX_MealPlanItems_MealPlanId_DayIndex_Meal_IsSnack_Slot",
                table: "MealPlanItems",
                columns: new[] { "MealPlanId", "DayIndex", "Meal", "IsSnack", "Slot" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_MealPlanItems_MealPlanId_DayIndex_Meal_IsSnack_Slot",
                table: "MealPlanItems");

            migrationBuilder.DropColumn(
                name: "UpdatedAt",
                table: "MealPlans");

            migrationBuilder.CreateIndex(
                name: "IX_MealPlanItems_MealPlanId",
                table: "MealPlanItems",
                column: "MealPlanId");
        }
    }
}
