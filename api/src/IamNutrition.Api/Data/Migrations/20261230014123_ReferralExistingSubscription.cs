using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace IamNutrition.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class ReferralExistingSubscription : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "ExistingSubscriptionId",
                table: "Referrals",
                type: "text",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "ExistingSubscriptionId",
                table: "Referrals");
        }
    }
}
