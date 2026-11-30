using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Split.Data;

#nullable disable

namespace Split.Migrations
{
    [DbContext(typeof(AppDbContext))]
    [Migration("20260612123000_AddGroupPhotoUrl")]
    /// <inheritdoc />
    public partial class AddGroupPhotoUrl : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "PhotoUrl",
                table: "Groups",
                type: "text",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "PhotoUrl",
                table: "Groups");
        }
    }
}
