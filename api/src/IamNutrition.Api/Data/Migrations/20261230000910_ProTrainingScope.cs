using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace IamNutrition.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class ProTrainingScope : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "SentAt",
                table: "WorkoutPlans",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<double>(
                name: "WeightKg",
                table: "WorkoutPlanItems",
                type: "double precision",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "Nutrition",
                table: "ProInvitations",
                type: "boolean",
                nullable: false,
                defaultValue: true);

            migrationBuilder.AddColumn<bool>(
                name: "Training",
                table: "ProInvitations",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "JournalConsentAt",
                table: "ProClientLinks",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "Nutrition",
                table: "ProClientLinks",
                type: "boolean",
                nullable: false,
                defaultValue: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "SessionsConsentAt",
                table: "ProClientLinks",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "Training",
                table: "ProClientLinks",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            // Until now a link was for nutrition, and accepting it was the consent to share the journal: it keeps its date.
            migrationBuilder.Sql("UPDATE \"ProClientLinks\" SET \"JournalConsentAt\" = \"ConsentAt\";");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "SentAt",
                table: "WorkoutPlans");

            migrationBuilder.DropColumn(
                name: "WeightKg",
                table: "WorkoutPlanItems");

            migrationBuilder.DropColumn(
                name: "Nutrition",
                table: "ProInvitations");

            migrationBuilder.DropColumn(
                name: "Training",
                table: "ProInvitations");

            migrationBuilder.DropColumn(
                name: "JournalConsentAt",
                table: "ProClientLinks");

            migrationBuilder.DropColumn(
                name: "Nutrition",
                table: "ProClientLinks");

            migrationBuilder.DropColumn(
                name: "SessionsConsentAt",
                table: "ProClientLinks");

            migrationBuilder.DropColumn(
                name: "Training",
                table: "ProClientLinks");
        }
    }
}
