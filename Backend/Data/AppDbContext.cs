using Microsoft.EntityFrameworkCore;
using Split.Models;

namespace Split.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options)
        : base(options) { }

    public DbSet<User>        Users        => Set<User>();
    public DbSet<Group>       Groups       => Set<Group>();
    public DbSet<GroupMember> GroupMembers => Set<GroupMember>();
    public DbSet<Expense>     Expenses     => Set<Expense>();
    public DbSet<Payment>     Payments     => Set<Payment>();
    public DbSet<Friendship>  Friendships  => Set<Friendship>();


    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        // --- GroupMember: composite PK ---
        modelBuilder.Entity<GroupMember>()
            .HasKey(gm => new { gm.GroupId, gm.UserId });

        // --- GroupMember → Group ---
        modelBuilder.Entity<GroupMember>()
            .HasOne(gm => gm.Group)
            .WithMany(g => g.Members)
            .HasForeignKey(gm => gm.GroupId)
            .OnDelete(DeleteBehavior.Cascade);

        // --- GroupMember → User ---
        modelBuilder.Entity<GroupMember>()
            .HasOne(gm => gm.User)
            .WithMany(u => u.GroupMemberships)
            .HasForeignKey(gm => gm.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        // --- Expense → Group ---
        modelBuilder.Entity<Expense>()
            .HasOne(e => e.Group)
            .WithMany(g => g.Expenses)
            .HasForeignKey(e => e.GroupId)
            .OnDelete(DeleteBehavior.Cascade);

        // --- Expense → User ---
        modelBuilder.Entity<Expense>()
            .HasOne(e => e.User)
            .WithMany(u => u.Expenses)
            .HasForeignKey(e => e.UserId)
            .OnDelete(DeleteBehavior.Restrict); // kullanıcı silinince harcama kalır

        // --- Para alanları: decimal(18,2) ---
        modelBuilder.Entity<Expense>()
            .Property(e => e.Amount)
            .HasColumnType("decimal(18,2)");

        // --- Payment → Expense ---
        modelBuilder.Entity<Payment>()
            .HasOne(p => p.Expense)
            .WithMany(e => e.Payments)
            .HasForeignKey(p => p.ExpenseId)
            .OnDelete(DeleteBehavior.Cascade);

        // --- Payment → FromUser ---
        modelBuilder.Entity<Payment>()
            .HasOne(p => p.FromUser)
            .WithMany(u => u.SentPayments)
            .HasForeignKey(p => p.FromUserId)
            .OnDelete(DeleteBehavior.Restrict);

        // --- Payment → ToUser ---
        modelBuilder.Entity<Payment>()
            .HasOne(p => p.ToUser)
            .WithMany(u => u.ReceivedPayments)
            .HasForeignKey(p => p.ToUserId)
            .OnDelete(DeleteBehavior.Restrict);

        // --- Payment Amount: decimal(18,2) ---
        modelBuilder.Entity<Payment>()
            .Property(p => p.Amount)
            .HasColumnType("decimal(18,2)");

        // --- Friendship → Requester ---
        modelBuilder.Entity<Friendship>()
            .HasOne(f => f.Requester)
            .WithMany(u => u.SentFriendRequests)
            .HasForeignKey(f => f.RequesterId)
            .OnDelete(DeleteBehavior.Restrict);

        // --- Friendship → Addressee ---
        modelBuilder.Entity<Friendship>()
            .HasOne(f => f.Addressee)
            .WithMany(u => u.ReceivedFriendRequests)
            .HasForeignKey(f => f.AddresseeId)
            .OnDelete(DeleteBehavior.Restrict);

        // --- Prevent duplicate friendships ---
        modelBuilder.Entity<Friendship>()
            .HasIndex(f => new { f.RequesterId, f.AddresseeId })
            .IsUnique();
    }
}
