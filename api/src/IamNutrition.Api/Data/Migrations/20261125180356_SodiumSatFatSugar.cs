using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace IamNutrition.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class SodiumSatFatSugar : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<double>(
                name: "SatFatG",
                table: "Foods",
                type: "double precision",
                nullable: true);

            migrationBuilder.AddColumn<double>(
                name: "SodiumMg",
                table: "Foods",
                type: "double precision",
                nullable: true);

            migrationBuilder.AddColumn<double>(
                name: "SugarG",
                table: "Foods",
                type: "double precision",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "SatFatG",
                table: "Foods");

            migrationBuilder.DropColumn(
                name: "SodiumMg",
                table: "Foods");

            migrationBuilder.DropColumn(
                name: "SugarG",
                table: "Foods");
        }
    }
}
