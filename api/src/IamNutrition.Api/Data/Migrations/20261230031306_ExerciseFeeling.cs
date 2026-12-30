using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace IamNutrition.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class ExerciseFeeling : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "AdjustedAt",
                table: "WorkoutPlanItems",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Feeling",
                table: "WorkoutLog",
                type: "character varying(10)",
                maxLength: 10,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "FeelingNote",
                table: "WorkoutLog",
                type: "character varying(200)",
                maxLength: 200,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "AdjustedAt",
                table: "WorkoutPlanItems");

            migrationBuilder.DropColumn(
                name: "Feeling",
                table: "WorkoutLog");

            migrationBuilder.DropColumn(
                name: "FeelingNote",
                table: "WorkoutLog");
        }
    }
}
