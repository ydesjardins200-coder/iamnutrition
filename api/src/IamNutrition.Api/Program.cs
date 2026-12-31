using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using IamNutrition.Api.Auth;
using IamNutrition.Api.Billing;
using IamNutrition.Api.Data;
using IamNutrition.Api.Endpoints;
using IamNutrition.Core.Nutrition;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Stripe;

var builder = WebApplication.CreateBuilder(args);
var config = builder.Configuration;

// Railway provides PORT.
if (Environment.GetEnvironmentVariable("PORT") is { Length: > 0 } port)
    builder.WebHost.UseUrls($"http://0.0.0.0:{port}");

// ---------- Data ----------
builder.Services.AddDbContext<AppDbContext>(o =>
{
    var cs = DatabaseUrl.Resolve(config);
    if (cs is not null) o.UseNpgsql(cs, npg => npg.EnableRetryOnFailure(3));
    else if (builder.Environment.IsEnvironment("Testing")) { /* configured by the tests */ }
    else throw new InvalidOperationException("ConnectionStrings:Default ou DATABASE_URL manquant.");
});

// ---------- Nutrition engine ----------
builder.Services.Configure<NutritionSettings>(config.GetSection("Nutrition"));
builder.Services.AddSingleton(sp => new NutritionEngine(sp.GetRequiredService<IOptions<NutritionSettings>>().Value));
builder.Services.AddSingleton(TimeProvider.System);

// Data Protection keys in Postgres: sessions survive redeploys.
builder.Services.AddDataProtection().SetApplicationName("iamnutrition").PersistKeysToDbContext<AppDbContext>();

// ---------- Auth (Identity, httpOnly cookie) ----------
builder.Services.AddAuthorization(o =>
{
    o.AddPolicy(Policies.Admin, p => p.RequireRole(Roles.Admin));
    o.AddPolicy(Policies.Content, p => p.RequireRole(Roles.Admin, Roles.Content));
    o.AddPolicy(Policies.Pro, p => p.RequireRole(Roles.Pro, Roles.Admin));
    o.AddPolicy(Policies.Premium, p => p.AddRequirements(new PremiumRequirement()));
    foreach (var f in Features.All) o.AddPolicy(Features.Policy(f.Code), p => p.AddRequirements(new FeatureRequirement(f.Code)));
});
builder.Services.AddScoped<IAuthorizationHandler, PremiumHandler>();
builder.Services.AddScoped<IAuthorizationHandler, FeatureHandler>();
builder.Services.AddMemoryCache();
builder.Services.AddScoped<FeatureStore>();
builder.Services.AddScoped<IamNutrition.Api.Shop.ShopCatalog>();

builder.Services.AddIdentityApiEndpoints<AppUser>(o =>
    {
        o.User.RequireUniqueEmail = true;
        o.Password.RequiredLength = 8;
        o.Password.RequireNonAlphanumeric = false;
        o.Password.RequireUppercase = false;
        o.Lockout.MaxFailedAccessAttempts = 8;
    })
    .AddRoles<IdentityRole<Guid>>()
    .AddEntityFrameworkStores<AppDbContext>();

builder.Services.ConfigureApplicationCookie(o =>
{
    o.Cookie.Name = "iam_session";
    o.Cookie.HttpOnly = true;
    o.Cookie.SameSite = SameSiteMode.Lax;
    o.Cookie.SecurePolicy = builder.Environment.IsDevelopment() || builder.Environment.IsEnvironment("Testing")
        ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always;
    o.ExpireTimeSpan = TimeSpan.FromDays(30);
    o.SlidingExpiration = true;
    // API: 401/403 instead of redirects.
    o.Events.OnRedirectToLogin = ctx => { ctx.Response.StatusCode = 401; return Task.CompletedTask; };
    o.Events.OnRedirectToAccessDenied = ctx => { ctx.Response.StatusCode = 403; return Task.CompletedTask; };
});

// Password reset links are valid for 2 hours.
builder.Services.Configure<DataProtectionTokenProviderOptions>(o => o.TokenLifespan = TimeSpan.FromHours(2));

// ---------- Email ----------
builder.Services.Configure<IamNutrition.Api.Email.EmailOptions>(config.GetSection("Email"));
builder.Services.AddHttpClient<IamNutrition.Api.Email.IEmailService, IamNutrition.Api.Email.EmailService>(c => c.Timeout = TimeSpan.FromSeconds(10));
// Signing in with Google or Apple: off until each provider's keys are set (ExternalAuth__Google__…, ExternalAuth__Apple__…).
builder.Services.Configure<ExternalAuthOptions>(config.GetSection("ExternalAuth"));
builder.Services.AddHttpClient<IExternalIdentity, ExternalIdentity>(c => c.Timeout = TimeSpan.FromSeconds(10));
// Meal photo: Disabled (default), Fake (local tests) or Anthropic (needs MealPhoto__ApiKey).
builder.Services.Configure<IamNutrition.Api.MealPhoto.MealPhotoOptions>(config.GetSection("MealPhoto"));
switch ((config["MealPhoto:Provider"] ?? "Disabled").ToLowerInvariant())
{
    case "fake":
        builder.Services.AddSingleton<IamNutrition.Api.MealPhoto.IMealPhotoAnalyzer, IamNutrition.Api.MealPhoto.FakeMealPhotoAnalyzer>();
        builder.Services.AddSingleton<IamNutrition.Api.MealPhoto.IRecipeIdeas, IamNutrition.Api.MealPhoto.FakeRecipeIdeas>();
        builder.Services.AddSingleton<IamNutrition.Api.MealPhoto.IMealTextParser, IamNutrition.Api.MealPhoto.FakeMealTextParser>();
        builder.Services.AddSingleton<IamNutrition.Api.MealPhoto.INutritionLabelReader, IamNutrition.Api.MealPhoto.FakeNutritionLabelReader>();
        break;
    case "anthropic":
        builder.Services.AddHttpClient<IamNutrition.Api.MealPhoto.IMealPhotoAnalyzer, IamNutrition.Api.MealPhoto.AnthropicMealPhotoAnalyzer>(c =>
        {
            c.BaseAddress = new Uri((config["MealPhoto:BaseUrl"] ?? "https://api.anthropic.com").TrimEnd('/') + "/");
            c.Timeout = TimeSpan.FromSeconds(45);
        });
        builder.Services.AddHttpClient<IamNutrition.Api.MealPhoto.IRecipeIdeas, IamNutrition.Api.MealPhoto.AnthropicRecipeIdeas>(c =>
        {
            c.BaseAddress = new Uri((config["MealPhoto:BaseUrl"] ?? "https://api.anthropic.com").TrimEnd('/') + "/");
            c.Timeout = TimeSpan.FromSeconds(60);
        });
        builder.Services.AddHttpClient<IamNutrition.Api.MealPhoto.INutritionLabelReader, IamNutrition.Api.MealPhoto.AnthropicNutritionLabelReader>(c =>
        {
            c.BaseAddress = new Uri((config["MealPhoto:BaseUrl"] ?? "https://api.anthropic.com").TrimEnd('/') + "/");
            c.Timeout = TimeSpan.FromSeconds(45);
        });
        builder.Services.AddHttpClient<IamNutrition.Api.MealPhoto.IMealTextParser, IamNutrition.Api.MealPhoto.AnthropicMealTextParser>(c =>
        {
            c.BaseAddress = new Uri((config["MealPhoto:BaseUrl"] ?? "https://api.anthropic.com").TrimEnd('/') + "/");
            c.Timeout = TimeSpan.FromSeconds(30);
        });
        break;
    default:
        builder.Services.AddSingleton<IamNutrition.Api.MealPhoto.IMealPhotoAnalyzer, IamNutrition.Api.MealPhoto.DisabledMealPhotoAnalyzer>();
        builder.Services.AddSingleton<IamNutrition.Api.MealPhoto.IRecipeIdeas, IamNutrition.Api.MealPhoto.DisabledRecipeIdeas>();
        builder.Services.AddSingleton<IamNutrition.Api.MealPhoto.IMealTextParser, IamNutrition.Api.MealPhoto.DisabledMealTextParser>();
        builder.Services.AddSingleton<IamNutrition.Api.MealPhoto.INutritionLabelReader, IamNutrition.Api.MealPhoto.DisabledNutritionLabelReader>();
        break;
}
// Notifications (Web Push, VAPID keys in Push__PublicKey / Push__PrivateKey) and the reminder loop.
builder.Services.Configure<IamNutrition.Api.Notifications.PushOptions>(config.GetSection("Push"));
builder.Services.AddHttpClient<IamNutrition.Api.Notifications.IPushSender, IamNutrition.Api.Notifications.WebPushSender>(c => c.Timeout = TimeSpan.FromSeconds(10))
    .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false });
builder.Services.AddScoped<IamNutrition.Api.Notifications.Notifier>();
builder.Services.AddScoped<IamNutrition.Api.Notifications.ReminderRunner>();
builder.Services.AddHostedService<IamNutrition.Api.Notifications.ReminderScheduler>();
// Open Food Facts (barcodes): free, no key; asks for an identifying User-Agent.
builder.Services.AddHttpClient<IamNutrition.Api.Foods.IOpenFoodFacts, IamNutrition.Api.Foods.OpenFoodFactsClient>(c =>
{
    c.BaseAddress = new Uri((config["OpenFoodFacts:BaseUrl"] ?? "https://world.openfoodfacts.org").TrimEnd('/') + "/");
    c.Timeout = TimeSpan.FromSeconds(6);
    c.DefaultRequestHeaders.TryAddWithoutValidation("User-Agent", config["OpenFoodFacts:UserAgent"] ?? "IAMNutrition/1.0");
});
builder.Services.AddScoped<IEmailSender<AppUser>, IamNutrition.Api.Email.IdentityEmailSender>();

// ---------- Stripe ----------
builder.Services.Configure<StripeOptions>(config.GetSection("Stripe"));
builder.Services.Configure<IamNutrition.Api.Shop.ShopOptions>(config.GetSection("Shop"));
builder.Services.AddSingleton<IStripeClient>(sp =>
{
    var o = sp.GetRequiredService<IOptions<StripeOptions>>().Value;
    return new StripeClient(o.IsConfigured ? o.SecretKey : "sk_test_not_configured");
});
builder.Services.AddSingleton<IBillingGateway, StripeBillingGateway>();
builder.Services.AddSingleton<ITestPayments, StripeTestPayments>();
// One-click purchase. "Fake" (end-to-end tests, demos) is honored only while Stripe has no key: it never replaces a real payment.
if (string.Equals(config["Shop:Gateway"], "Fake", StringComparison.OrdinalIgnoreCase) && string.IsNullOrWhiteSpace(config["Stripe:SecretKey"]))
    builder.Services.AddSingleton<IamNutrition.Api.Shop.IShopGateway, IamNutrition.Api.Shop.FakeShopGateway>();
else
    builder.Services.AddSingleton<IamNutrition.Api.Shop.IShopGateway, IamNutrition.Api.Shop.StripeShopGateway>();

// ---------- HTTP ----------
// Enums as names only: "Active", never 99 (an unknown number used to be saved and crash the calculations later).
builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.Converters.Add(new JsonStringEnumConverter(allowIntegerValues: false)));
builder.Services.Configure<ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    o.KnownNetworks.Clear();
    o.KnownProxies.Clear();
});
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p
    .WithOrigins((config["App:WebUrl"] ?? "http://localhost:3000").TrimEnd('/'))
    .AllowCredentials().AllowAnyHeader().AllowAnyMethod()));
// A removed role (or a changed password elsewhere) reaches open sessions within a minute, not the default 30.
builder.Services.Configure<SecurityStampValidatorOptions>(o => o.ValidationInterval = TimeSpan.FromMinutes(1));
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = 429;
    o.AddPolicy("public", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ClientKey.Of(ctx, config),
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 120, Window = TimeSpan.FromMinutes(1) }));
    // Public forms (anti-spam): 5 submissions per 10 min per IP.
    o.AddPolicy("forms", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ClientKey.Of(ctx, config),
        _ => new FixedWindowRateLimiterOptions { PermitLimit = config.GetValue("RateLimits:FormsPer10Min", 5), Window = TimeSpan.FromMinutes(10) }));
    // Errors reported by browsers: a page that breaks in a loop is worth a few lines, not thousands.
    o.AddPolicy("errors", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ClientKey.Of(ctx, config),
        _ => new FixedWindowRateLimiterOptions { PermitLimit = config.GetValue("RateLimits:ErrorsPer10Min", 30), Window = TimeSpan.FromMinutes(10) }));
    // Sign-in, sign-up, password reset (credential stuffing): per IP and per minute, on top of the account lockout.
    o.AddPolicy("auth", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ClientKey.Of(ctx, config),
        _ => new FixedWindowRateLimiterOptions { PermitLimit = config.GetValue("RateLimits:AuthPerMinute", 10), Window = TimeSpan.FromMinutes(1) }));
});
builder.Services.AddProblemDetails();
// Error log (Admin › Erreurs): what broke in the API or in a browser, without personal data.
builder.Services.AddSingleton<IamNutrition.Api.Errors.ErrorLog>();
builder.Services.AddHostedService<IamNutrition.Api.Errors.ErrorLogWriter>();
builder.Services.AddExceptionHandler<IamNutrition.Api.Errors.ErrorLogHandler>();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(o => o.SupportNonNullableReferenceTypes());

var app = builder.Build();

app.UseForwardedHeaders();
app.UseExceptionHandler();
if (app.Environment.IsProduction()) app.UseHsts();
// Security headers on every answer; API answers (health data) are never cached by browsers or proxies.
app.Use(async (ctx, next) =>
{
    var h = ctx.Response.Headers;
    h["X-Content-Type-Options"] = "nosniff";
    h["X-Frame-Options"] = "DENY";
    h["Referrer-Policy"] = "no-referrer";
    h["Cross-Origin-Resource-Policy"] = "same-site";
    if (ctx.Request.Path.StartsWithSegments("/api")) h.CacheControl = "no-store";
    await next();
});
if (!app.Environment.IsProduction())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}
app.UseCors();
app.Use(async (ctx, next) =>
{
    var p = ctx.Request.Path;
    if (p.StartsWithSegments("/api/auth/refresh") || p.StartsWithSegments("/api/auth/forgotPassword") || p.StartsWithSegments("/api/auth/resetPassword")
        || p.StartsWithSegments("/api/auth/resendConfirmationEmail") || p.StartsWithSegments("/api/auth/manage"))
    {
        ctx.Response.StatusCode = 404;
        return;
    }
    await next();
});
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/health", () => Results.Ok(new { status = "ok" })).AllowAnonymous().ExcludeFromDescription();
// For uptime monitors: also checks the database (503 if Postgres does not answer). No data in the answer.
app.MapGet("/health/ready", async (AppDbContext db, CancellationToken ct) =>
{
    try
    {
        using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        cts.CancelAfter(TimeSpan.FromSeconds(5));
        return await db.Database.CanConnectAsync(cts.Token)
            ? Results.Ok(new { status = "ok", database = "ok" })
            : Results.Json(new { status = "degraded", database = "down" }, statusCode: 503);
    }
    catch (Exception e) when (e is OperationCanceledException or Npgsql.NpgsqlException)
    {
        return Results.Json(new { status = "degraded", database = "down" }, statusCode: 503);
    }
}).AllowAnonymous().ExcludeFromDescription();
app.MapExternalSignIn(); // before Identity's own /api/auth routes: its "/external" is ours
app.MapGroup("/api/auth").WithTags("Auth").RequireRateLimiting("auth").MapIdentityApi<AppUser>();
// Lets the admin check that rate limits see the real visitor (through the site) and not the proxy.
app.MapGet("/api/meta/rate-key", (HttpContext ctx) => Results.Ok(new { via = ClientKey.Via(ctx, config) })).AllowAnonymous().ExcludeFromDescription();
app.MapAccount();
app.MapNutrition();
app.MapFoods();
app.MapBilling();
app.MapProAccess();
app.MapTracking();
app.MapMealPlans();
app.MapPlanTemplates();
app.MapTraining();
app.MapGuidedSession();
app.MapFeeling();
app.MapHealthCheck();
app.MapPreferences();
app.MapAds();
app.MapMealPhoto();
app.MapJournalAssist();
app.MapAdmin();
app.MapContent();
app.MapRecipes();
app.MapImages();
app.MapBroadcasts();
app.MapAdminBilling();
app.MapAdminTesters();
app.MapRetention();
app.MapPrompts();
app.MapFirstWeek();
app.MapNotifications();
app.MapMyFoods();
app.MapRecap();
app.MapBadges();
app.MapFridge();
app.MapRecipeIdeas();
app.MapPro();
app.MapLinks();
app.MapProTraining();
app.MapProPlans();
app.MapReferrals();
IamNutrition.Api.Shop.ShopEndpoints.MapShop(app);
IamNutrition.Api.Shop.ShopAdminEndpoints.MapShopAdmin(app);
IamNutrition.Api.Shop.ShopTrialPrices.MapShopTrialPrices(app);
IamNutrition.Api.Shop.ShopReadiness.MapShopReadiness(app);
IamNutrition.Api.Shop.ShopOrders.MapShopOrders(app);
IamNutrition.Api.Email.EmailReminders.MapEmailReminders(app);
IamNutrition.Api.Errors.ErrorEndpoints.MapErrors(app);
app.MapTestimonials();

// ---------- Startup: migrations + seed ----------
using (var scope = app.Services.CreateScope())
{
    var sp = scope.ServiceProvider;
    var db = sp.GetRequiredService<AppDbContext>();
    var log = sp.GetRequiredService<ILoggerFactory>().CreateLogger("Startup");
    if (db.Database.IsRelational()) await db.Database.MigrateAsync();
    else await db.Database.EnsureCreatedAsync();
    var shopSeeded = await IamNutrition.Api.Shop.ShopCatalog.SeedAsync(db, sp.GetRequiredService<Microsoft.Extensions.Options.IOptions<IamNutrition.Api.Shop.ShopOptions>>().Value);
    if (shopSeeded > 0) log.LogInformation("{Count} produits de la boutique repris de la configuration", shopSeeded);
    var seeded = await FoodSeeder.SeedAsync(db, app.Environment.ContentRootPath);
    if (seeded > 0) log.LogInformation("{Count} aliments importés", seeded);
    var filled = await FoodSeeder.BackfillAsync(db, app.Environment.ContentRootPath);
    if (filled > 0) log.LogInformation("{Count} aliments complétés (sodium, gras saturés, sucres)", filled);
    var extra = await ExtraFoodSeeder.SeedAsync(db, app.Environment.ContentRootPath);
    if (extra > 0) log.LogInformation("{Count} aliments de restaurant et gâteries importés", extra);
    var micros = await MicroSeeder.SeedAsync(db, app.Environment.ContentRootPath);
    if (micros > 0) log.LogInformation("{Count} aliments complétés (vitamines et minéraux)", micros);
    var gi = await MicroSeeder.SeedGlycemicAsync(db, app.Environment.ContentRootPath);
    if (gi > 0) log.LogInformation("{Count} aliments complétés (indice glycémique)", gi);
    var photos = await FoodImageSeeder.SeedAsync(db, app.Environment.ContentRootPath);
    if (photos > 0) log.LogInformation("{Count} aliments avec photo", photos);
    var exercises = await TrainingSeeder.SeedAsync(db);
    if (exercises > 0) log.LogInformation("{Count} exercices ajoutés à la bibliothèque", exercises);
    if (config.GetValue("Templates:SeedExamples", false))
    {
        var templates = await TemplateSeeder.SeedAsync(db, sp.GetRequiredService<NutritionEngine>().Settings, log);
        if (templates > 0) log.LogInformation("{Count} plans types exemples créés", templates);
        var recipes = await RecipeSeeder.SeedAsync(db, log);
        if (recipes > 0) log.LogInformation("{Count} recettes de départ créées (brouillons)", recipes);
        var published = await RecipeSeeder.PublishAsync(db);
        if (published > 0) log.LogInformation("{Count} recettes de départ publiées", published);
        var programs = await TrainingSeeder.SeedProgramsAsync(db);
        if (programs > 0) log.LogInformation("{Count} programmes d'entraînement exemples créés", programs);
    }
    await IdentitySeeder.SeedAsync(sp, config, log);
}

app.Run();

public partial class Program;
