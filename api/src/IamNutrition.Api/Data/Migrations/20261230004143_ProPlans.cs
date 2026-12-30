using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace IamNutrition.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class ProPlans : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "FromProPlanId",
                table: "WorkoutPlans",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "ProPlanId",
                table: "WorkoutPlans",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "FromProPlanId",
                table: "MealPlans",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "ProPlanId",
                table: "MealPlans",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "ProPlans",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ProUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    Name = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    Notes = table.Column<string>(type: "character varying(4000)", maxLength: 4000, nullable: true),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ProPlans", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ProPlans_AspNetUsers_ProUserId",
                        column: x => x.ProUserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_WorkoutPlans_FromProPlanId",
                table: "WorkoutPlans",
                column: "FromProPlanId");

            migrationBuilder.CreateIndex(
                name: "IX_WorkoutPlans_ProPlanId",
                table: "WorkoutPlans",
                column: "ProPlanId");

            migrationBuilder.CreateIndex(
                name: "IX_MealPlans_FromProPlanId",
                table: "MealPlans",
                column: "FromProPlanId");

            migrationBuilder.CreateIndex(
                name: "IX_MealPlans_ProPlanId",
                table: "MealPlans",
                column: "ProPlanId");

            migrationBuilder.CreateIndex(
                name: "IX_ProPlans_ProUserId",
                table: "ProPlans",
                column: "ProUserId");

            migrationBuilder.AddForeignKey(
                name: "FK_MealPlans_ProPlans_FromProPlanId",
                table: "MealPlans",
                column: "FromProPlanId",
                principalTable: "ProPlans",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);

            migrationBuilder.AddForeignKey(
                name: "FK_MealPlans_ProPlans_ProPlanId",
                table: "MealPlans",
                column: "ProPlanId",
                principalTable: "ProPlans",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_WorkoutPlans_ProPlans_FromProPlanId",
                table: "WorkoutPlans",
                column: "FromProPlanId",
                principalTable: "ProPlans",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);

            migrationBuilder.AddForeignKey(
                name: "FK_WorkoutPlans_ProPlans_ProPlanId",
                table: "WorkoutPlans",
                column: "ProPlanId",
                principalTable: "ProPlans",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_MealPlans_ProPlans_FromProPlanId",
                table: "MealPlans");

            migrationBuilder.DropForeignKey(
                name: "FK_MealPlans_ProPlans_ProPlanId",
                table: "MealPlans");

            migrationBuilder.DropForeignKey(
                name: "FK_WorkoutPlans_ProPlans_FromProPlanId",
                table: "WorkoutPlans");

            migrationBuilder.DropForeignKey(
                name: "FK_WorkoutPlans_ProPlans_ProPlanId",
                table: "WorkoutPlans");

            migrationBuilder.DropTable(
                name: "ProPlans");

            migrationBuilder.DropIndex(
                name: "IX_WorkoutPlans_FromProPlanId",
                table: "WorkoutPlans");

            migrationBuilder.DropIndex(
                name: "IX_WorkoutPlans_ProPlanId",
                table: "WorkoutPlans");

            migrationBuilder.DropIndex(
                name: "IX_MealPlans_FromProPlanId",
                table: "MealPlans");

            migrationBuilder.DropIndex(
                name: "IX_MealPlans_ProPlanId",
                table: "MealPlans");

            migrationBuilder.DropColumn(
                name: "FromProPlanId",
                table: "WorkoutPlans");

            migrationBuilder.DropColumn(
                name: "ProPlanId",
                table: "WorkoutPlans");

            migrationBuilder.DropColumn(
                name: "FromProPlanId",
                table: "MealPlans");

            migrationBuilder.DropColumn(
                name: "ProPlanId",
                table: "MealPlans");
        }
    }
}
