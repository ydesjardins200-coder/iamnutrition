using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace IamNutrition.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class PlanTargets : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<double>(
                name: "TargetCarbG",
                table: "MealPlans",
                type: "double precision",
                nullable: true);

            migrationBuilder.AddColumn<double>(
                name: "TargetFatG",
                table: "MealPlans",
                type: "double precision",
                nullable: true);

            migrationBuilder.AddColumn<double>(
                name: "TargetKcal",
                table: "MealPlans",
                type: "double precision",
                nullable: true);

            migrationBuilder.AddColumn<double>(
                name: "TargetProteinG",
                table: "MealPlans",
                type: "double precision",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "TargetCarbG",
                table: "MealPlans");

            migrationBuilder.DropColumn(
                name: "TargetFatG",
                table: "MealPlans");

            migrationBuilder.DropColumn(
                name: "TargetKcal",
                table: "MealPlans");

            migrationBuilder.DropColumn(
                name: "TargetProteinG",
                table: "MealPlans");
        }
    }
}
