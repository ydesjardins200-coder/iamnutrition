using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace IamNutrition.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class ServingAndFasting : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "FastingHabit",
                table: "Profiles",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "ServingLabel",
                table: "Foods",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<double>(
                name: "ServingQuantity",
                table: "Foods",
                type: "double precision",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "FastingHabit",
                table: "Profiles");

            migrationBuilder.DropColumn(
                name: "ServingLabel",
                table: "Foods");

            migrationBuilder.DropColumn(
                name: "ServingQuantity",
                table: "Foods");
        }
    }
}
