using Microsoft.AspNetCore.DataProtection.EntityFrameworkCore;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Data;

public sealed class AppDbContext(DbContextOptions<AppDbContext> options)
    : IdentityDbContext<AppUser, IdentityRole<Guid>, Guid>(options), IDataProtectionKeyContext
{
    /// <summary>Data Protection keys (session cookies): persisted so they survive redeploys.</summary>
    public DbSet<DataProtectionKey> DataProtectionKeys => Set<DataProtectionKey>();

    public DbSet<Profile> Profiles => Set<Profile>();
    public DbSet<ProfileExercise> ProfileExercises => Set<ProfileExercise>();
    public DbSet<Food> Foods => Set<Food>();
    public DbSet<RecipeIngredient> RecipeIngredients => Set<RecipeIngredient>();
    public DbSet<FoodLogEntry> FoodLog => Set<FoodLogEntry>();
    public DbSet<FavoriteFood> FavoriteFoods => Set<FavoriteFood>();
    public DbSet<FridgeItem> FridgeItems => Set<FridgeItem>();
    public DbSet<RecipeIdeaUsage> RecipeIdeaUsages => Set<RecipeIdeaUsage>();
    public DbSet<WeightLogEntry> WeightLog => Set<WeightLogEntry>();
    public DbSet<HabitLog> HabitLogs => Set<HabitLog>();
    public DbSet<ProNote> ProNotes => Set<ProNote>();
    public DbSet<ProInvitation> ProInvitations => Set<ProInvitation>();
    public DbSet<ProClientLink> ProClientLinks => Set<ProClientLink>();
    public DbSet<ClientSupplement> ClientSupplements => Set<ClientSupplement>();
    public DbSet<QuestionnaireResponse> Questionnaires => Set<QuestionnaireResponse>();
    public DbSet<MealPlan> MealPlans => Set<MealPlan>();
    public DbSet<MealPlanItem> MealPlanItems => Set<MealPlanItem>();
    public DbSet<MealPlanTemplate> MealPlanTemplates => Set<MealPlanTemplate>();
    public DbSet<PlanProgram> PlanPrograms => Set<PlanProgram>();
    public DbSet<MealPhotoUsage> MealPhotoUsages => Set<MealPhotoUsage>();
    public DbSet<PushDevice> PushDevices => Set<PushDevice>();
    public DbSet<NotificationSettings> NotificationSettings => Set<NotificationSettings>();
    public DbSet<MemberPreferences> MemberPreferences => Set<MemberPreferences>();
    public DbSet<NotificationLog> NotificationLogs => Set<NotificationLog>();
    public DbSet<Subscription> Subscriptions => Set<Subscription>();
    public DbSet<CommerceEvent> CommerceEvents => Set<CommerceEvent>();
    public DbSet<PremiumPrompt> PremiumPrompts => Set<PremiumPrompt>();
    public DbSet<PromptSettingsRow> PromptSettings => Set<PromptSettingsRow>();
    public DbSet<ProAccessRequest> ProAccessRequests => Set<ProAccessRequest>();
    public DbSet<AdminAuditEntry> AdminAudit => Set<AdminAuditEntry>();
    public DbSet<FeatureSetting> FeatureSettings => Set<FeatureSetting>();
    public DbSet<FoodSearchMiss> FoodSearchMisses => Set<FoodSearchMiss>();
    public DbSet<ErrorReport> ErrorReports => Set<ErrorReport>();
    public DbSet<Testimonial> Testimonials => Set<Testimonial>();
    public DbSet<StoredImage> Images => Set<StoredImage>();
    public DbSet<ShopProductRow> ShopProducts => Set<ShopProductRow>();
    public DbSet<ShopSettingsRow> ShopSettings => Set<ShopSettingsRow>();
    public DbSet<CoachMessage> CoachMessages => Set<CoachMessage>();
    public DbSet<Exercise> Exercises => Set<Exercise>();
    public DbSet<WorkoutPlan> WorkoutPlans => Set<WorkoutPlan>();
    public DbSet<WorkoutPlanItem> WorkoutPlanItems => Set<WorkoutPlanItem>();
    public DbSet<WorkoutTemplate> WorkoutTemplates => Set<WorkoutTemplate>();
    public DbSet<WorkoutLogEntry> WorkoutLog => Set<WorkoutLogEntry>();
    public DbSet<Ad> Ads => Set<Ad>();
    public DbSet<ProPromoCode> ProPromoCodes => Set<ProPromoCode>();
    public DbSet<Referral> Referrals => Set<Referral>();
    public DbSet<ReferralEarning> ReferralEarnings => Set<ReferralEarning>();
    public DbSet<ProPlan> ProPlans => Set<ProPlan>();
    public DbSet<ReferralSettings> ReferralSettings => Set<ReferralSettings>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        base.OnModelCreating(b);

        b.Entity<AppUser>(e => { e.Property(x => x.ProDisplayName).HasMaxLength(100); e.Property(x => x.OfferedPremiumNote).HasMaxLength(200); });
        b.Entity<FeatureSetting>(e => { e.HasKey(x => x.Code); e.Property(x => x.Code).HasMaxLength(40); });
        b.Entity<FoodSearchMiss>(e => { e.HasKey(x => x.Term); e.Property(x => x.Term).HasMaxLength(80); e.HasIndex(x => x.Count); });
        b.Entity<CoachMessage>(e => { e.HasKey(x => x.Key); e.Property(x => x.Key).HasMaxLength(40); e.Property(x => x.Text).HasMaxLength(300); });
        b.Entity<ErrorReport>(e =>
        {
            e.HasIndex(x => x.Fingerprint).IsUnique(); e.HasIndex(x => x.LastAt);
            e.Property(x => x.Fingerprint).HasMaxLength(32); e.Property(x => x.Source).HasMaxLength(8); e.Property(x => x.Kind).HasMaxLength(120);
            e.Property(x => x.Message).HasMaxLength(240); e.Property(x => x.Location).HasMaxLength(160); e.Property(x => x.Frames).HasMaxLength(1000);
            e.Property(x => x.Version).HasMaxLength(7); e.Property(x => x.Browser).HasMaxLength(40);
        });
        b.Entity<AdminAuditEntry>(e =>
        {
            e.HasIndex(x => x.At);
            e.Property(x => x.ActorEmail).HasMaxLength(256);
            e.Property(x => x.Action).HasMaxLength(60);
            e.Property(x => x.Target).HasMaxLength(256);
            e.Property(x => x.Details).HasMaxLength(1000);
        });

        b.Entity<Profile>(e =>
        {
            e.HasIndex(x => x.UserId).IsUnique().HasFilter("\"UserId\" IS NOT NULL");
            e.HasIndex(x => x.ProUserId);
            e.Property(x => x.FirstName).HasMaxLength(100);
            e.Property(x => x.LastName).HasMaxLength(100);
            e.Property(x => x.Sex).HasConversion<string>().HasMaxLength(1);
            e.Property(x => x.ActivityLevel).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Goal).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.UnitSystem).HasConversion<string>().HasMaxLength(10).HasDefaultValue(UnitSystem.Imperial);
            e.Property(x => x.ContactEmail).HasMaxLength(256);
            e.Property(x => x.HealthAnswers).HasColumnType("jsonb").HasConversion(
                v => v == null ? null : System.Text.Json.JsonSerializer.Serialize(v, (System.Text.Json.JsonSerializerOptions?)null),
                v => v == null ? null : System.Text.Json.JsonSerializer.Deserialize<Dictionary<string, bool>>(v, (System.Text.Json.JsonSerializerOptions?)null),
                new Microsoft.EntityFrameworkCore.ChangeTracking.ValueComparer<Dictionary<string, bool>?>(
                    (a, b) => a == null ? b == null : b != null && a.Count == b.Count && !a.Except(b).Any(),
                    v => v == null ? 0 : v.Aggregate(0, (h, kv) => HashCode.Combine(h, kv.Key, kv.Value)),
                    v => v == null ? null : new Dictionary<string, bool>(v)));
            e.HasMany(x => x.Exercises).WithOne().HasForeignKey(x => x.ProfileId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<AppUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<AppUser>().WithMany().HasForeignKey(x => x.ProUserId).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<ProfileExercise>(e => e.Property(x => x.ActivityCode).HasMaxLength(40));

        b.Entity<StoredImage>(e => e.Property(x => x.ContentType).HasMaxLength(20));
        b.Entity<Testimonial>(e => { e.Property(x => x.Name).HasMaxLength(60); e.Property(x => x.Detail).HasMaxLength(80); e.Property(x => x.Text).HasMaxLength(500); });
        b.Entity<ShopProductRow>(e =>
        {
            e.ToTable("ShopProducts");
            e.Ignore(x => x.HasSheet);
            e.Property(x => x.Description).HasMaxLength(2000); e.Property(x => x.Ingredients).HasMaxLength(2000);
            e.Property(x => x.Directions).HasMaxLength(1000); e.Property(x => x.Warnings).HasMaxLength(1000); e.Property(x => x.Npn).HasMaxLength(8);
            e.Property(x => x.Id).HasMaxLength(40);
            e.Property(x => x.Name).HasMaxLength(80);
            e.Property(x => x.Brand).HasMaxLength(60);
            e.Property(x => x.Format).HasMaxLength(80);
            e.Property(x => x.ImageUrl).HasMaxLength(300);
        });
        b.Entity<ShopSettingsRow>(e => { e.ToTable("ShopSettings"); e.Property(x => x.Id).ValueGeneratedNever(); });
        b.Entity<Food>(e =>
        {
            e.Property(x => x.Name).HasMaxLength(300);
            e.Property(x => x.NormalizedName).HasMaxLength(300);
            e.Property(x => x.Group).HasConversion<string>().HasMaxLength(10);
            e.Property(x => x.Unit).HasConversion<string>().HasMaxLength(12);
            e.Property(x => x.Source).HasMaxLength(20);
            e.Property(x => x.Description).HasMaxLength(300);
            e.Property(x => x.Instructions).HasMaxLength(6000);
            e.Property(x => x.Barcode).HasMaxLength(20);
            e.HasIndex(x => x.NormalizedName);
            e.HasIndex(x => x.Barcode);
            e.HasIndex(x => new { x.Group, x.IsActive });
            e.HasIndex(x => x.OwnerProfileId);
            e.Ignore(x => x.IsRecipe);
            e.Property(x => x.Micros).HasColumnType("jsonb").HasConversion(
                v => v == null ? null : System.Text.Json.JsonSerializer.Serialize(v, (System.Text.Json.JsonSerializerOptions?)null),
                v => v == null ? null : System.Text.Json.JsonSerializer.Deserialize<Dictionary<string, double>>(v, (System.Text.Json.JsonSerializerOptions?)null),
                new Microsoft.EntityFrameworkCore.ChangeTracking.ValueComparer<Dictionary<string, double>?>(
                    (a, b) => a == null ? b == null : b != null && a.Count == b.Count && !a.Except(b).Any(),
                    v => v == null ? 0 : v.Aggregate(0, (h, kv) => HashCode.Combine(h, kv.Key, kv.Value)),
                    v => v == null ? null : new Dictionary<string, double>(v)));
            e.HasOne<Profile>().WithMany().HasForeignKey(x => x.OwnerProfileId).OnDelete(DeleteBehavior.Cascade);
            e.HasMany(x => x.Ingredients).WithOne().HasForeignKey(x => x.RecipeFoodId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<RecipeIngredient>(e =>
        {
            e.HasIndex(x => x.RecipeFoodId);
            e.HasOne(x => x.Food).WithMany().HasForeignKey(x => x.FoodId).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<RecipeIdeaUsage>(e =>
        {
            e.HasIndex(x => new { x.ProfileId, x.CreatedAt });
            e.HasOne<Profile>().WithMany().HasForeignKey(x => x.ProfileId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<FridgeItem>(e =>
        {
            e.Property(x => x.Name).HasMaxLength(120);
            e.Property(x => x.Unit).HasMaxLength(20);
            e.Property(x => x.Location).HasConversion<string>().HasMaxLength(10);
            e.HasIndex(x => new { x.ProfileId, x.Out });
            e.HasOne<Profile>().WithMany().HasForeignKey(x => x.ProfileId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Food).WithMany().HasForeignKey(x => x.FoodId).OnDelete(DeleteBehavior.SetNull);
        });

        b.Entity<FavoriteFood>(e =>
        {
            e.HasKey(x => new { x.ProfileId, x.FoodId });
            e.HasOne<Profile>().WithMany().HasForeignKey(x => x.ProfileId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Food).WithMany().HasForeignKey(x => x.FoodId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<FoodLogEntry>(e =>
        {
            e.Property(x => x.Meal).HasConversion<string>().HasMaxLength(10);
            e.HasIndex(x => new { x.ProfileId, x.Date });
            e.HasIndex(x => new { x.ProfileId, x.ClientId }).IsUnique();
            e.HasOne<Profile>().WithMany().HasForeignKey(x => x.ProfileId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Food).WithMany().HasForeignKey(x => x.FoodId).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<WeightLogEntry>(e =>
        {
            e.HasIndex(x => new { x.ProfileId, x.Date }).IsUnique();
            e.HasOne<Profile>().WithMany().HasForeignKey(x => x.ProfileId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<ProInvitation>(e =>
        {
            e.Property(x => x.TokenHash).HasMaxLength(64);
            e.HasIndex(x => x.TokenHash).IsUnique();
            e.HasOne<Profile>().WithMany().HasForeignKey(x => x.ClientProfileId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<ProClientLink>(e =>
        {
            e.HasIndex(x => x.ClientProfileId).IsUnique().HasFilter("\"RevokedAt\" IS NULL");
            e.HasIndex(x => x.UserId);
            e.HasOne<Profile>().WithMany().HasForeignKey(x => x.ClientProfileId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<AppUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<ClientSupplement>(e =>
        {
            e.Property(x => x.ProductId).HasMaxLength(40);
            e.Property(x => x.Note).HasMaxLength(500);
            e.HasIndex(x => x.ProfileId);
            e.HasOne<Profile>().WithMany().HasForeignKey(x => x.ProfileId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<ProNote>(e =>
        {
            e.Property(x => x.Text).HasMaxLength(4000);
            e.HasIndex(x => new { x.ProfileId, x.CreatedAt });
            e.HasOne<Profile>().WithMany().HasForeignKey(x => x.ProfileId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<QuestionnaireResponse>(e =>
        {
            e.Property(x => x.Kind).HasConversion<string>().HasMaxLength(12);
            e.Property(x => x.AnswersJson).HasColumnType("jsonb");
            e.HasIndex(x => new { x.ProfileId, x.Kind });
            e.HasOne<Profile>().WithMany().HasForeignKey(x => x.ProfileId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<HabitLog>(e =>
        {
            e.HasIndex(x => new { x.ProfileId, x.Date }).IsUnique();
            e.HasOne<Profile>().WithMany().HasForeignKey(x => x.ProfileId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<MealPlan>(e =>
        {
            e.Property(x => x.Name).HasMaxLength(150);
            e.Property(x => x.Kind).HasConversion<string>().HasMaxLength(10);
            e.HasIndex(x => x.ProfileId);
            e.HasOne<Profile>().WithMany().HasForeignKey(x => x.ProfileId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<ProPlan>().WithMany().HasForeignKey(x => x.ProPlanId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<ProPlan>().WithMany().HasForeignKey(x => x.FromProPlanId).OnDelete(DeleteBehavior.SetNull);
            e.HasMany(x => x.Items).WithOne().HasForeignKey(x => x.MealPlanId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<MealPlanTemplate>(e =>
        {
            e.Property(x => x.Goal).HasConversion<string>().HasMaxLength(12);
            e.Property(x => x.Summary).HasMaxLength(200);
            e.Property(x => x.Description).HasMaxLength(4000);
            e.HasOne(x => x.Plan).WithOne().HasForeignKey<MealPlanTemplate>(x => x.Id).OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(x => new { x.IsPublished, x.SortOrder });
        });

        b.Entity<PushDevice>(e =>
        {
            e.Property(x => x.Endpoint).HasMaxLength(1000);
            e.Property(x => x.P256dh).HasMaxLength(200);
            e.Property(x => x.Auth).HasMaxLength(100);
            e.HasIndex(x => x.Endpoint).IsUnique();
            e.HasIndex(x => x.UserId);
            e.HasOne<AppUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<NotificationSettings>(e =>
        {
            e.HasKey(x => x.ProfileId);
            e.Property(x => x.TimeZone).HasMaxLength(64);
            e.HasOne<Profile>().WithOne().HasForeignKey<NotificationSettings>(x => x.ProfileId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<MemberPreferences>(e =>
        {
            e.HasKey(x => x.ProfileId);
            e.Property(x => x.Sport).HasColumnType("jsonb");
            e.HasOne<Profile>().WithOne().HasForeignKey<MemberPreferences>(x => x.ProfileId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<NotificationLog>(e =>
        {
            e.Property(x => x.Kind).HasMaxLength(40);
            e.HasIndex(x => new { x.ProfileId, x.Kind, x.LocalDate }).IsUnique();
            e.HasOne<Profile>().WithMany().HasForeignKey(x => x.ProfileId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<MealPhotoUsage>(e =>
        {
            e.HasIndex(x => new { x.ProfileId, x.CreatedAt });
            e.HasOne<Profile>().WithMany().HasForeignKey(x => x.ProfileId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<PlanProgram>(e =>
        {
            e.Property(x => x.Goal).HasConversion<string>().HasMaxLength(12);
            e.Property(x => x.Duration).HasConversion<string>().HasMaxLength(6);
            e.Property(x => x.TemplateName).HasMaxLength(150);
            e.HasIndex(x => x.ProfileId).IsUnique().HasFilter("\"EndedAt\" IS NULL");
            e.HasOne<Profile>().WithMany().HasForeignKey(x => x.ProfileId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<MealPlanTemplate>().WithMany().HasForeignKey(x => x.TemplateId).OnDelete(DeleteBehavior.SetNull);
            e.HasOne<MealPlan>().WithMany().HasForeignKey(x => x.MealPlanId).OnDelete(DeleteBehavior.SetNull);
        });

        b.Entity<MealPlanItem>(e =>
        {
            e.Property(x => x.Meal).HasConversion<string>().HasMaxLength(10);
            e.Property(x => x.SlotGroup).HasConversion<string>().HasMaxLength(10);
            e.HasIndex(x => new { x.MealPlanId, x.DayIndex, x.Meal, x.IsSnack, x.Slot }).IsUnique();
            e.HasOne(x => x.Food).WithMany().HasForeignKey(x => x.FoodId).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<Subscription>(e =>
        {
            e.HasIndex(x => x.UserId).IsUnique();
            e.HasIndex(x => x.StripeCustomerId).IsUnique();
            e.HasIndex(x => x.StripeSubscriptionId);
            e.Property(x => x.StripeCustomerId).HasMaxLength(64);
            e.Property(x => x.StripeSubscriptionId).HasMaxLength(64);
            e.Property(x => x.StripePriceId).HasMaxLength(64);
            e.Property(x => x.Status).HasMaxLength(24);
            e.HasOne<AppUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<CommerceEvent>(e =>
        {
            e.HasIndex(x => x.Key).IsUnique();
            e.HasIndex(x => new { x.Name, x.At });
            e.HasIndex(x => x.Source);
            e.Property(x => x.Key).HasMaxLength(160);
            e.Property(x => x.Name).HasMaxLength(40);
            e.Property(x => x.Source).HasMaxLength(100);
            e.Property(x => x.Plan).HasMaxLength(12);
            e.Property(x => x.Payment).HasMaxLength(100);
            e.HasOne<AppUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.SetNull);
        });

        b.Entity<PremiumPrompt>(e =>
        {
            e.HasKey(x => new { x.UserId, x.Key });
            e.Property(x => x.Key).HasMaxLength(24);
            e.HasOne<AppUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });
        b.Entity<PromptSettingsRow>(e => e.Property(x => x.Id).ValueGeneratedNever());

        b.Entity<Exercise>(e =>
        {
            e.Property(x => x.Name).HasMaxLength(120);
            e.Property(x => x.NormalizedName).HasMaxLength(120);
            e.Property(x => x.Kind).HasConversion<string>().HasMaxLength(10);
            e.Property(x => x.Muscle).HasConversion<string>().HasMaxLength(12);
            e.Property(x => x.Equipment).HasConversion<string>().HasMaxLength(14);
            e.Property(x => x.Level).HasConversion<string>().HasMaxLength(14);
            e.Property(x => x.Measure).HasConversion<string>().HasMaxLength(8);
            e.Property(x => x.Instructions).HasMaxLength(3000);
            e.Property(x => x.ImageUrl).HasMaxLength(300);
            e.Property(x => x.Source).HasMaxLength(20);
            e.HasIndex(x => x.NormalizedName).IsUnique();
        });

        b.Entity<WorkoutPlan>(e =>
        {
            e.Property(x => x.Name).HasMaxLength(150);
            e.Property(x => x.Notes).HasMaxLength(4000);
            e.HasIndex(x => x.ProfileId);
            e.HasOne<Profile>().WithMany().HasForeignKey(x => x.ProfileId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<ProPlan>().WithMany().HasForeignKey(x => x.ProPlanId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<ProPlan>().WithMany().HasForeignKey(x => x.FromProPlanId).OnDelete(DeleteBehavior.SetNull);
            e.HasMany(x => x.Items).WithOne().HasForeignKey(x => x.WorkoutPlanId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<ProPlan>(e =>
        {
            e.Property(x => x.Name).HasMaxLength(150);
            e.Property(x => x.Notes).HasMaxLength(4000);
            e.HasIndex(x => x.ProUserId);
            e.HasOne<AppUser>().WithMany().HasForeignKey(x => x.ProUserId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<WorkoutPlanItem>(e =>
        {
            e.Property(x => x.Note).HasMaxLength(200);
            e.HasIndex(x => new { x.WorkoutPlanId, x.DayIndex, x.Position });
            e.HasOne(x => x.Exercise).WithMany().HasForeignKey(x => x.ExerciseId).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<WorkoutTemplate>(e =>
        {
            e.Property(x => x.Goal).HasConversion<string>().HasMaxLength(12);
            e.Property(x => x.Level).HasConversion<string>().HasMaxLength(14);
            e.Property(x => x.Place).HasConversion<string>().HasMaxLength(8);
            e.Property(x => x.Summary).HasMaxLength(200);
            e.Property(x => x.Description).HasMaxLength(4000);
            e.Property(x => x.AuthorName).HasMaxLength(100);
            e.Property(x => x.ImageUrl).HasMaxLength(300);
            e.HasOne(x => x.Plan).WithOne().HasForeignKey<WorkoutTemplate>(x => x.Id).OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(x => new { x.IsPublished, x.SortOrder });
        });

        b.Entity<WorkoutLogEntry>(e =>
        {
            e.HasIndex(x => new { x.ProfileId, x.Date });
            e.Property(x => x.Feeling).HasConversion<string>().HasMaxLength(10);
            e.Property(x => x.FeelingNote).HasMaxLength(200);
            e.HasOne<Profile>().WithMany().HasForeignKey(x => x.ProfileId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Exercise).WithMany().HasForeignKey(x => x.ExerciseId).OnDelete(DeleteBehavior.Restrict);
            e.Property(x => x.SetLog).HasColumnType("jsonb").HasConversion(
                v => v == null ? null : System.Text.Json.JsonSerializer.Serialize(v, (System.Text.Json.JsonSerializerOptions?)null),
                v => v == null ? null : System.Text.Json.JsonSerializer.Deserialize<List<LoggedSet>>(v, (System.Text.Json.JsonSerializerOptions?)null),
                new Microsoft.EntityFrameworkCore.ChangeTracking.ValueComparer<List<LoggedSet>?>(
                    (a, b) => a == null ? b == null : b != null && a.SequenceEqual(b),
                    v => v == null ? 0 : v.Aggregate(0, (h, x) => HashCode.Combine(h, x)),
                    v => v == null ? null : v.ToList()));
        });

        b.Entity<Ad>(e =>
        {
            e.Property(x => x.Kind).HasConversion<string>().HasMaxLength(10);
            e.Property(x => x.Slot).HasConversion<string>().HasMaxLength(8);
            e.Property(x => x.Audience).HasConversion<string>().HasMaxLength(10);
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(10);
            e.Property(x => x.AdvertiserName).HasMaxLength(100);
            e.Property(x => x.Title).HasMaxLength(80);
            e.Property(x => x.Body).HasMaxLength(200);
            e.Property(x => x.CtaLabel).HasMaxLength(30);
            e.Property(x => x.Url).HasMaxLength(500);
            e.Property(x => x.ImageUrl).HasMaxLength(300);
            e.Property(x => x.RejectReason).HasMaxLength(300);
            e.HasIndex(x => new { x.Status, x.Slot });
        });

        b.Entity<ProPromoCode>(e =>
        {
            e.Property(x => x.Code).HasMaxLength(20);
            e.HasIndex(x => x.Code).IsUnique();
            e.HasIndex(x => x.ProUserId).IsUnique();
            e.HasOne<AppUser>().WithMany().HasForeignKey(x => x.ProUserId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<Referral>(e =>
        {
            e.Property(x => x.Code).HasMaxLength(20);
            e.HasIndex(x => x.UserId).IsUnique();
            e.HasIndex(x => x.ProUserId);
            e.HasOne<AppUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<AppUser>().WithMany().HasForeignKey(x => x.ProUserId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<ReferralEarning>(e =>
        {
            e.Property(x => x.Kind).HasConversion<string>().HasMaxLength(15);
            e.Property(x => x.SourceId).HasMaxLength(100);
            e.Property(x => x.RatePct).HasPrecision(5, 2);
            e.HasIndex(x => x.SourceId).IsUnique();
            e.HasIndex(x => new { x.ProUserId, x.PaidOutAt });
            e.HasIndex(x => x.ReversesId);
            e.HasOne<AppUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.SetNull);
            e.HasOne<AppUser>().WithMany().HasForeignKey(x => x.ProUserId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<ReferralSettings>(e =>
        {
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.SubscriptionRatePct).HasPrecision(5, 2);
            e.Property(x => x.ShopRatePct).HasPrecision(5, 2);
        });

        b.Entity<ProAccessRequest>(e =>
        {
            e.Property(x => x.Name).HasMaxLength(100);
            e.Property(x => x.Email).HasMaxLength(256);
            e.Property(x => x.PracticeType).HasMaxLength(30);
            e.HasIndex(x => x.Email).IsUnique();
        });
    }
}
