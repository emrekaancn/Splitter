using Microsoft.EntityFrameworkCore;
using Split.Models;
using Split.Services;

namespace Split.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options)
        : base(options) { }

    public DbSet<User>          Users          => Set<User>();
    public DbSet<Group>         Groups         => Set<Group>();
    public DbSet<GroupMember>   GroupMembers   => Set<GroupMember>();
    public DbSet<Expense>       Expenses       => Set<Expense>();
    public DbSet<ExpenseShare>  ExpenseShares  => Set<ExpenseShare>();
    public DbSet<Settlement>    Settlements    => Set<Settlement>();
    public DbSet<Friendship>    Friendships    => Set<Friendship>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        // --- Group ---
        modelBuilder.Entity<Group>()
            .Property(g => g.Currency)
            .HasMaxLength(3)
            .HasDefaultValue(Currencies.Default);

        // --- GroupMember: composite PK ---
        modelBuilder.Entity<GroupMember>()
            .HasKey(gm => new { gm.GroupId, gm.UserId });

        modelBuilder.Entity<GroupMember>()
            .HasOne(gm => gm.Group)
            .WithMany(g => g.Members)
            .HasForeignKey(gm => gm.GroupId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<GroupMember>()
            .HasOne(gm => gm.User)
            .WithMany(u => u.GroupMemberships)
            .HasForeignKey(gm => gm.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        // --- Expense ---
        modelBuilder.Entity<Expense>(expense =>
        {
            expense.Property(e => e.Amount).HasColumnType("decimal(18,2)");
            expense.Property(e => e.Category).IsRequired();
            expense.Property(e => e.SplitType)
                .HasConversion<string>()
                .HasMaxLength(16)
                .HasDefaultValue(SplitType.Equal);

            expense.HasOne(e => e.Group)
                .WithMany(g => g.Expenses)
                .HasForeignKey(e => e.GroupId)
                .OnDelete(DeleteBehavior.Cascade);

            expense.HasOne(e => e.PaidBy)
                .WithMany(u => u.PaidExpenses)
                .HasForeignKey(e => e.PaidByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            expense.HasOne(e => e.CreatedBy)
                .WithMany()
                .HasForeignKey(e => e.CreatedByUserId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        // --- ExpenseShare: PK (ExpenseId, UserId) ---
        modelBuilder.Entity<ExpenseShare>(share =>
        {
            share.HasKey(s => new { s.ExpenseId, s.UserId });
            share.Property(s => s.ShareAmount).HasColumnType("decimal(18,2)");
            share.Property(s => s.Value).HasColumnType("decimal(18,4)");

            share.HasOne(s => s.Expense)
                .WithMany(e => e.Shares)
                .HasForeignKey(s => s.ExpenseId)
                .OnDelete(DeleteBehavior.Cascade);

            share.HasOne(s => s.User)
                .WithMany()
                .HasForeignKey(s => s.UserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // --- Settlement ---
        modelBuilder.Entity<Settlement>(settlement =>
        {
            settlement.Property(s => s.Amount).HasColumnType("decimal(18,2)");
            settlement.Property(s => s.Status).HasConversion<string>().HasMaxLength(16);
            settlement.Property(s => s.Note).HasMaxLength(200);
            settlement.HasIndex(s => new { s.GroupId, s.Status });

            settlement.HasOne(s => s.Group)
                .WithMany(g => g.Settlements)
                .HasForeignKey(s => s.GroupId)
                .OnDelete(DeleteBehavior.Cascade);

            settlement.HasOne(s => s.FromUser)
                .WithMany()
                .HasForeignKey(s => s.FromUserId)
                .OnDelete(DeleteBehavior.Restrict);

            settlement.HasOne(s => s.ToUser)
                .WithMany()
                .HasForeignKey(s => s.ToUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // --- Friendship ---
        modelBuilder.Entity<Friendship>()
            .HasOne(f => f.Requester)
            .WithMany(u => u.SentFriendRequests)
            .HasForeignKey(f => f.RequesterId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<Friendship>()
            .HasOne(f => f.Addressee)
            .WithMany(u => u.ReceivedFriendRequests)
            .HasForeignKey(f => f.AddresseeId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<Friendship>()
            .HasIndex(f => new { f.RequesterId, f.AddresseeId })
            .IsUnique();
    }
}
