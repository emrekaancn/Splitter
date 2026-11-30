using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Split.Data;

#nullable disable

namespace Split.Migrations
{
    [DbContext(typeof(AppDbContext))]
    [Migration("20260620090000_AddUserAvatarKey")]
    public partial class AddUserAvatarKey : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "AvatarKey",
                table: "Users",
                type: "text",
                nullable: false,
                defaultValue: "smiley-mint");
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "AvatarKey",
                table: "Users");
        }
    }
}
