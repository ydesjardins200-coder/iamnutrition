using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using IamNutrition.Api.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace IamNutrition.Tests;

/// <summary>Pros' promo codes: one referrer per member, a commission per payment at the admin's rates, counted once.</summary>
public sealed class ReferralTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private async Task<(HttpClient Client, Guid UserId, string Customer)> AccountAsync(string? proName = null)
    {
        var email = $"r{Guid.NewGuid():N}@test.local";
        var c = factory.NewClient();
        (await c.PostAsJsonAsync("/api/auth/register", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        var customer = $"cus_{Guid.NewGuid():N}";
        Guid id;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var users = scope.ServiceProvider.GetRequiredService<UserManager<AppUser>>();
            var user = (await users.FindByEmailAsync(email))!;
            user.EmailConfirmed = true;
            if (proName is not null) { user.ProDisplayName = proName; await users.AddToRoleAsync(user, "Pro"); }
            await users.UpdateAsync(user);
            id = user.Id;
            db.Subscriptions.Add(new Subscription { UserId = id, StripeCustomerId = customer });
            await db.SaveChangesAsync();
        }
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        return (c, id, customer);
    }

    private async Task<HttpResponseMessage> WebhookAsync(object evt)
    {
        var payload = JsonSerializer.Serialize(evt);
        var ts = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var sig = Convert.ToHexString(HMACSHA256.HashData(Encoding.UTF8.GetBytes(ApiFactory.WebhookSecret), Encoding.UTF8.GetBytes($"{ts}.{payload}"))).ToLowerInvariant();
        var req = new HttpRequestMessage(HttpMethod.Post, "/api/billing/webhook") { Content = new StringContent(payload, Encoding.UTF8, "application/json") };
        req.Headers.Add("Stripe-Signature", $"t={ts},v1={sig}");
        return await factory.NewClient().SendAsync(req);
    }

    private static object InvoicePaid(string id, string customer, long subtotal, bool shop = false, string? subscription = null) => new
    {
        id = $"evt_{Guid.NewGuid():N}", @object = "event", api_version = "2025-01-01", created = DateTimeOffset.UtcNow.ToUnixTimeSeconds(), type = "invoice.paid", livemode = false, pending_webhooks = 1,
        data = new { @object = new { id, @object = "invoice", customer, subtotal, total = subtotal, amount_paid = Math.Max(0, subtotal), status = "paid", billing_reason = shop ? "manual" : "subscription_cycle", metadata = shop ? new Dictionary<string, string> { ["kind"] = "shop" } : new Dictionary<string, string>(),
            parent = subscription is null ? null : new { type = "subscription_details", subscription_details = new { subscription } } } },
    };

    private static object ShopSession(string id, string customer, long subtotal) => new
    {
        id = $"evt_{Guid.NewGuid():N}", @object = "event", api_version = "2025-01-01", created = DateTimeOffset.UtcNow.ToUnixTimeSeconds(), type = "checkout.session.completed", livemode = false, pending_webhooks = 1,
        data = new { @object = new { id, @object = "checkout.session", customer, mode = "payment", payment_status = "paid", amount_subtotal = subtotal, metadata = new Dictionary<string, string> { ["kind"] = "shop" } } },
    };

    [Fact]
    public async Task A_pros_code_credits_them_once_per_payment_at_the_admins_rates()
    {
        var admin = factory.NewClient();
        (await admin.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email = "admin@test.local", password = "AdminPass123" })).EnsureSuccessStatusCode();
        var (pro, _, _) = await AccountAsync("Julie Tremblay, Dt.P.");
        var (member, memberId, customer) = await AccountAsync();
        var (other, _, otherCustomer) = await AccountAsync();

        // A member has no pro portal; the admin page is for admins.
        Assert.Equal(HttpStatusCode.Forbidden, (await member.GetAsync("/api/pro/promo")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await pro.GetAsync("/api/admin/referrals")).StatusCode);

        // The pro gets a code from their name, then picks their own.
        var promo = await pro.GetFromJsonAsync<JsonElement>("/api/pro/promo");
        Assert.Equal("JULIE", promo.GetProperty("code").GetString());
        Assert.EndsWith("/inscription?code=JULIE", promo.GetProperty("link").GetString());
        Assert.Equal(HttpStatusCode.BadRequest, (await pro.PutAsJsonAsync("/api/pro/promo", new { code = "a b" })).StatusCode);
        promo = await (await pro.PutAsJsonAsync("/api/pro/promo", new { code = "santé2027" })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("SANTE2027", promo.GetProperty("code").GetString());
        var (pro2, _, _) = await AccountAsync("Julie Roy");
        Assert.Equal("JULIE", (await pro2.GetFromJsonAsync<JsonElement>("/api/pro/promo")).GetProperty("code").GetString()); // free again
        Assert.Equal(HttpStatusCode.Conflict, (await pro2.PutAsJsonAsync("/api/pro/promo", new { code = "sante2027" })).StatusCode);

        // The sign-up form checks the code without an account: only the pro's public name comes back.
        var anon = factory.NewClient();
        Assert.Equal(HttpStatusCode.NotFound, (await anon.GetAsync("/api/promo/INCONNU")).StatusCode);
        Assert.Equal("Julie Tremblay, Dt.P.", (await anon.GetFromJsonAsync<JsonElement>("/api/promo/sante2027")).GetProperty("proName").GetString());

        // The member enters the code: once, not their own, and another pro's code afterwards is refused.
        Assert.Equal(HttpStatusCode.NotFound, (await member.PostAsJsonAsync("/api/account/promo", new { code = "INCONNU" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await pro.PostAsJsonAsync("/api/account/promo", new { code = "SANTE2027" })).StatusCode);
        (await member.PostAsJsonAsync("/api/account/promo", new { code = " sante2027 " })).EnsureSuccessStatusCode();
        (await member.PostAsJsonAsync("/api/account/promo", new { code = "SANTE2027" })).EnsureSuccessStatusCode(); // same code again: fine
        Assert.Equal(HttpStatusCode.Conflict, (await member.PostAsJsonAsync("/api/account/promo", new { code = "JULIE" })).StatusCode);
        Assert.Equal("Julie Tremblay, Dt.P.", (await member.GetFromJsonAsync<JsonElement>("/api/account/promo")).GetProperty("proName").GetString());
        Assert.Contains("SANTE2027", await member.GetStringAsync("/api/account/export"));

        // Rate 0 (default): a payment credits nothing.
        (await WebhookAsync(InvoicePaid("in_zero", customer, 7999))).EnsureSuccessStatusCode();
        Assert.Equal(0, (await pro.GetFromJsonAsync<JsonElement>("/api/pro/promo")).GetProperty("earned").GetProperty("owedCents").GetInt64());

        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync("/api/admin/referrals/rates", new { subscriptionRatePct = 80, shopRatePct = 10 })).StatusCode);
        (await admin.PutAsJsonAsync("/api/admin/referrals/rates", new { subscriptionRatePct = 20, shopRatePct = 10 })).EnsureSuccessStatusCode();

        // Subscription 79,99 $ at 20 % = 16,00 $; the same event again counts once.
        var sub = InvoicePaid("in_sub", customer, 7999);
        (await WebhookAsync(sub)).EnsureSuccessStatusCode();
        (await WebhookAsync(sub)).EnsureSuccessStatusCode();
        // One-click order (invoice marked shop) 59,99 $ at 10 % = 6,00 $; checkout order 100,00 $ at 10 % = 10,00 $.
        (await WebhookAsync(InvoicePaid("in_shop", customer, 5999, shop: true))).EnsureSuccessStatusCode();
        (await WebhookAsync(ShopSession("cs_shop", customer, 10000))).EnsureSuccessStatusCode();
        // A member nobody referred credits nobody.
        (await WebhookAsync(InvoicePaid("in_other", otherCustomer, 7999))).EnsureSuccessStatusCode();
        Assert.False((await other.GetFromJsonAsync<JsonElement>("/api/account/promo")).TryGetProperty("code", out var none) && none.ValueKind == JsonValueKind.String);

        promo = await pro.GetFromJsonAsync<JsonElement>("/api/pro/promo");
        var earned = promo.GetProperty("earned");
        Assert.Equal(1, promo.GetProperty("members").GetInt32());
        Assert.Equal((1600, 1600, 3200, 0), (earned.GetProperty("subscriptionCents").GetInt64(), earned.GetProperty("shopCents").GetInt64(), earned.GetProperty("owedCents").GetInt64(), earned.GetProperty("paidCents").GetInt64()));
        // The pro sees totals only: nothing that names the member.
        Assert.DoesNotContain(memberId.ToString(), promo.GetRawText());

        // Admin: the row, paying it out (once), the journal.
        var view = await admin.GetFromJsonAsync<JsonElement>("/api/admin/referrals");
        var row = view.GetProperty("pros").EnumerateArray().Single(r => r.GetProperty("code").GetString() == "SANTE2027");
        Assert.Equal(3200, row.GetProperty("earned").GetProperty("owedCents").GetInt64());
        var proId = row.GetProperty("proUserId").GetString();
        Assert.Equal(3200, (await (await admin.PostAsync($"/api/admin/referrals/{proId}/paid", null)).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("paidCents").GetInt64());
        Assert.Equal(HttpStatusCode.Conflict, (await admin.PostAsync($"/api/admin/referrals/{proId}/paid", null)).StatusCode);
        earned = (await pro.GetFromJsonAsync<JsonElement>("/api/pro/promo")).GetProperty("earned");
        Assert.Equal((0, 3200), (earned.GetProperty("owedCents").GetInt64(), earned.GetProperty("paidCents").GetInt64()));
        var audit = await admin.GetFromJsonAsync<JsonElement>("/api/admin/audit");
        Assert.Contains(audit.EnumerateArray(), a => a.GetProperty("action").GetString() == "referral.paid" && a.GetProperty("target").GetString() == "SANTE2027");

        // A stopped code takes no new member; what it earned stays.
        (await admin.PutAsJsonAsync($"/api/admin/referrals/{proId}/active", new { isActive = false })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound, (await anon.GetAsync("/api/promo/SANTE2027")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await other.PostAsJsonAsync("/api/account/promo", new { code = "SANTE2027" })).StatusCode);

        // The member deletes their account: the commission lines stay, without the member.
        using var del = new HttpRequestMessage(HttpMethod.Delete, "/api/account") { Content = JsonContent.Create(new { password = "Password123" }) };
        (await member.SendAsync(del)).EnsureSuccessStatusCode();
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.False(await db.Referrals.AnyAsync(r => r.UserId == memberId));
        Assert.Equal(3, await db.ReferralEarnings.CountAsync(e => e.UserId == null && e.CommissionCents > 0));
    }

    private static object Refunded(string type, string charge) => new
    {
        id = $"evt_{Guid.NewGuid():N}", @object = "event", api_version = "2025-01-01", created = DateTimeOffset.UtcNow.ToUnixTimeSeconds(), type, livemode = false, pending_webhooks = 1,
        data = new { @object = type == "charge.refunded" ? (object)new { id = charge, @object = "charge" } : new { id = "re_1", @object = "refund", charge } },
    };

    [Fact]
    public async Task A_refund_told_before_the_payment_leaves_no_commission_and_a_handmade_invoice_earns_none()
    {
        var admin = factory.NewClient();
        (await admin.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email = "admin@test.local", password = "AdminPass123" })).EnsureSuccessStatusCode();
        (await admin.PutAsJsonAsync("/api/admin/referrals/rates", new { subscriptionRatePct = 20, shopRatePct = 10 })).EnsureSuccessStatusCode();
        try
        {
            var (pro, _, _) = await AccountAsync("Marc Avance");
            var (member, _, customer) = await AccountAsync();
            var code = (await pro.GetFromJsonAsync<JsonElement>("/api/pro/promo")).GetProperty("code").GetString();
            (await member.PostAsJsonAsync("/api/account/promo", new { code })).EnsureSuccessStatusCode();
            async Task<long> Owed() => (await pro.GetFromJsonAsync<JsonElement>("/api/pro/promo")).GetProperty("earned").GetProperty("owedCents").GetInt64();

            foreach (var (payment, sale, notice) in new[] { ("ch_early1", "in_early", InvoicePaid("in_early", customer, 7999)), ("ch_early2", "cs_early", ShopSession("cs_early", customer, 10000)) })
            {
                factory.Billing.AddPayment(customer, payment, 9197);
                factory.Billing.Sources[payment] = sale;
                factory.Billing.SetRefunded(payment, 9197);
                (await WebhookAsync(new { id = $"evt_{Guid.NewGuid():N}", @object = "event", api_version = "2025-01-01", created = DateTimeOffset.UtcNow.ToUnixTimeSeconds(), type = "charge.refunded", livemode = false, pending_webhooks = 1, data = new { @object = new { id = payment, @object = "charge", customer } } })).EnsureSuccessStatusCode();
                (await WebhookAsync(notice)).EnsureSuccessStatusCode();
                (await WebhookAsync(notice)).EnsureSuccessStatusCode();
                Assert.Equal(0, await Owed());
            }
            (await WebhookAsync(new { id = $"evt_{Guid.NewGuid():N}", @object = "event", api_version = "2025-01-01", created = DateTimeOffset.UtcNow.ToUnixTimeSeconds(), type = "invoice.paid", livemode = false, pending_webhooks = 1,
                data = new { @object = new { id = "in_hand", @object = "invoice", customer, subtotal = 5000, total = 5000, amount_paid = 5000, status = "paid", billing_reason = "manual", metadata = new Dictionary<string, string>() } } })).EnsureSuccessStatusCode();
            Assert.Equal(0, await Owed());
        }
        finally { (await admin.PutAsJsonAsync("/api/admin/referrals/rates", new { subscriptionRatePct = 0, shopRatePct = 0 })).EnsureSuccessStatusCode(); }
    }

    [Fact]
    public async Task A_refund_takes_the_commission_back_in_proportion_even_after_the_payout()
    {
        var admin = factory.NewClient();
        (await admin.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email = "admin@test.local", password = "AdminPass123" })).EnsureSuccessStatusCode();
        (await admin.PutAsJsonAsync("/api/admin/referrals/rates", new { subscriptionRatePct = 20, shopRatePct = 10 })).EnsureSuccessStatusCode();
        var (pro, proId, _) = await AccountAsync("Marc Gagnon");
        var (member, memberId, customer) = await AccountAsync();
        var code = (await pro.GetFromJsonAsync<JsonElement>("/api/pro/promo")).GetProperty("code").GetString();
        (await member.PostAsJsonAsync("/api/account/promo", new { code })).EnsureSuccessStatusCode();
        async Task<(long Sub, long Shop, long Owed, long Paid, long Back)> EarnedAsync()
        {
            var e = (await pro.GetFromJsonAsync<JsonElement>("/api/pro/promo")).GetProperty("earned");
            long C(string n) => e.GetProperty(n).GetInt64();
            return (C("subscriptionCents"), C("shopCents"), C("owedCents"), C("paidCents"), C("refundedCents"));
        }
        async Task RefundAsync(string charge, long total, string type = "charge.refunded")
        {
            factory.Billing.SetRefunded(charge, total);
            (await WebhookAsync(Refunded(type, charge))).EnsureSuccessStatusCode();
        }

        // Subscription 79,99 $ before taxes (91,97 $ charged): 16,00 $. Shop 100,00 $ (126,97 $ with shipping and taxes): 10,00 $.
        var (inv, cs, chSub, chShop) = ($"in_{Guid.NewGuid():N}", $"cs_{Guid.NewGuid():N}", $"ch_{Guid.NewGuid():N}", $"ch_{Guid.NewGuid():N}");
        (await WebhookAsync(InvoicePaid(inv, customer, 7999))).EnsureSuccessStatusCode();
        (await WebhookAsync(ShopSession(cs, customer, 10000))).EnsureSuccessStatusCode();
        factory.Billing.AddPayment(customer, chSub, 9197); factory.Billing.Sources[chSub] = inv;
        factory.Billing.AddPayment(customer, chShop, 12697); factory.Billing.Sources[chShop] = cs;
        Assert.Equal((1600, 1000, 2600, 0, 0), await EarnedAsync());

        // Half the subscription refunded, the notice sent twice at once: 8,00 $ taken back, once. Then the rest.
        factory.Billing.SetRefunded(chSub, 4599);
        foreach (var r in await Task.WhenAll(WebhookAsync(Refunded("charge.refunded", chSub)), WebhookAsync(Refunded("charge.refunded", chSub)))) r.EnsureSuccessStatusCode();
        Assert.Equal((800, 1000, 1800, 0, 800), await EarnedAsync());
        await RefundAsync(chSub, 9197);
        Assert.Equal((0, 1000, 1000, 0, 1600), await EarnedAsync());

        // Paid out, then the shop order is refunded: what was paid stays paid, the pro owes it on the next payout.
        (await admin.PostAsync($"/api/admin/referrals/{proId}/paid", null)).EnsureSuccessStatusCode();
        await RefundAsync(chShop, 12697);
        Assert.Equal((0, 0, -1000, 1000, 2600), await EarnedAsync());
        Assert.Equal(HttpStatusCode.Conflict, (await admin.PostAsync($"/api/admin/referrals/{proId}/paid", null)).StatusCode);
        // The bank refuses that refund: the commission comes back.
        await RefundAsync(chShop, 0, "refund.failed");
        Assert.Equal((0, 1000, 0, 1000, 1600), await EarnedAsync());

        // A payment without a commission, or unknown to us: nothing, and Stripe gets its "ok".
        factory.Billing.AddPayment(customer, "ch_sans", 5000); factory.Billing.Sources["ch_sans"] = "in_sans_ristourne";
        await RefundAsync("ch_sans", 5000);
        (await WebhookAsync(Refunded("charge.refunded", "ch_inconnu"))).EnsureSuccessStatusCode();
        Assert.Equal((0, 1000, 0, 1000, 1600), await EarnedAsync());

        // Refunded from Admin › Membres: applied at once, and Stripe's notice afterwards changes nothing.
        (await admin.PostAsJsonAsync($"/api/admin/members/{memberId}/billing/refund", new { paymentId = chShop, amountCents = (long?)null, reason = "Commande perdue", cancelNow = false, requestId = Guid.NewGuid() })).EnsureSuccessStatusCode();
        Assert.Equal((0, 0, -1000, 1000, 2600), await EarnedAsync());
        (await WebhookAsync(Refunded("charge.refunded", chShop))).EnsureSuccessStatusCode();
        Assert.Equal((0, 0, -1000, 1000, 2600), await EarnedAsync());

        // From 6 months (49,99 $) to 1 month on day 21 (amounts of a real Stripe preview): the invoice gives a 41,01 $ credit,
        // which then pays the monthly invoices. In the end, the commission is on what was really paid: 49,99 $.
        var before = (await EarnedAsync()).Sub;
        (await WebhookAsync(InvoicePaid($"in_{Guid.NewGuid():N}", customer, 4999))).EnsureSuccessStatusCode();
        var credit = InvoicePaid($"in_{Guid.NewGuid():N}", customer, -4101);
        (await WebhookAsync(credit)).EnsureSuccessStatusCode();
        (await WebhookAsync(credit)).EnsureSuccessStatusCode();
        Assert.Equal(before + 1000 - 820, (await EarnedAsync()).Sub);
        // A credit never takes back more than the member brought.
        (await WebhookAsync(InvoicePaid($"in_{Guid.NewGuid():N}", customer, -90000))).EnsureSuccessStatusCode();
        Assert.Equal(0, (await EarnedAsync()).Sub);
        // A member nobody was credited for: nothing.
        var (late, _, lateCustomer) = await AccountAsync();
        (await late.PostAsJsonAsync("/api/account/promo", new { code })).EnsureSuccessStatusCode();
        (await WebhookAsync(InvoicePaid($"in_{Guid.NewGuid():N}", lateCustomer, -4101))).EnsureSuccessStatusCode();
        Assert.Equal(0, (await EarnedAsync()).Sub);

        // Back to no commission for the other tests.
        (await admin.PutAsJsonAsync("/api/admin/referrals/rates", new { subscriptionRatePct = 0, shopRatePct = 0 })).EnsureSuccessStatusCode();
    }

    /// <summary>Accepts, sharing nothing. Returns whether a commission was announced before.</summary>
    private static async Task<bool> AcceptAsync(HttpClient pro, HttpClient member)
    {
        var code = await InviteAsync(pro);
        var info = await member.GetFromJsonAsync<JsonElement>($"/api/invitations/{code}");
        (await member.PostAsJsonAsync($"/api/invitations/{code}/accept", new { shareJournal = false, shareSessions = false })).EnsureSuccessStatusCode();
        return info.GetProperty("commission").ValueKind == JsonValueKind.Object;
    }

    [Fact]
    public async Task An_accepted_invitation_refers_the_member_unless_another_pro_did_or_the_pro_may_not_earn()
    {
        var admin = factory.NewClient();
        (await admin.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email = "admin@test.local", password = "AdminPass123" })).EnsureSuccessStatusCode();
        (await admin.PutAsJsonAsync("/api/admin/referrals/rates", new { subscriptionRatePct = 20, shopRatePct = 10 })).EnsureSuccessStatusCode();
        try
        {
            var (pro, proId, _) = await AccountAsync("Alex Entraîneur");
            var (order, orderId, _) = await AccountAsync("Nadia Nutrition");
            async Task<long> Owed(HttpClient p) => (await p.GetFromJsonAsync<JsonElement>("/api/pro/promo")).GetProperty("earned").GetProperty("owedCents").GetInt64();
            async Task<int> Members(HttpClient p) => (await p.GetFromJsonAsync<JsonElement>("/api/pro/promo")).GetProperty("members").GetInt32();
            async Task<string?> ReferredBy(HttpClient m) => (await m.GetFromJsonAsync<JsonElement>("/api/account/promo")).GetProperty("proName").GetString();

            // The admin sees a pro who has no code yet, and settles them before their first client.
            var row = (await admin.GetFromJsonAsync<JsonElement>("/api/admin/referrals")).GetProperty("pros").EnumerateArray().Single(r => r.GetProperty("proUserId").GetGuid() == orderId);
            Assert.Equal(JsonValueKind.Null, row.GetProperty("code").ValueKind);
            (await admin.PutAsJsonAsync($"/api/admin/referrals/{orderId}/commission", new { noCommission = true })).EnsureSuccessStatusCode();
            Assert.Equal(HttpStatusCode.Forbidden, (await pro.PutAsJsonAsync($"/api/admin/referrals/{proId}/commission", new { noCommission = false })).StatusCode);

            // Accepted without sharing anything: referred, and told so beforehand. The pro never opened their code page.
            var (member, _, customer) = await AccountAsync();
            Assert.True(await AcceptAsync(pro, member));
            Assert.Equal("Alex Entraîneur", await ReferredBy(member));
            (await WebhookAsync(InvoicePaid($"in_{Guid.NewGuid():N}", customer, 7999))).EnsureSuccessStatusCode();
            Assert.Equal(1600, await Owed(pro));

            // Invited by a second pro: the first one keeps the member, and no commission is announced.
            var (second, _, _) = await AccountAsync("Béa Deuxième");
            Assert.False(await AcceptAsync(second, member));
            Assert.Equal("Alex Entraîneur", await ReferredBy(member));
            Assert.Equal(0, await Members(second));

            // "Sans ristourne": nobody is referred, nothing is announced, and even a code earns nothing.
            var (patient, _, patientCustomer) = await AccountAsync();
            Assert.False(await AcceptAsync(order, patient));
            Assert.Null(await ReferredBy(patient));
            var code = (await order.GetFromJsonAsync<JsonElement>("/api/pro/promo")).GetProperty("code").GetString();
            (await patient.PostAsJsonAsync("/api/account/promo", new { code })).EnsureSuccessStatusCode();
            (await WebhookAsync(InvoicePaid($"in_{Guid.NewGuid():N}", patientCustomer, 7999))).EnsureSuccessStatusCode();
            Assert.Equal(0, await Owed(order));

            // Settled later, for a pro who already earned: what is owed stays, nothing is added, and a credit still takes back.
            (await admin.PutAsJsonAsync($"/api/admin/referrals/{proId}/commission", new { noCommission = true })).EnsureSuccessStatusCode();
            (await WebhookAsync(InvoicePaid($"in_{Guid.NewGuid():N}", customer, 7999))).EnsureSuccessStatusCode();
            Assert.Equal(1600, await Owed(pro));
            (await WebhookAsync(InvoicePaid($"in_{Guid.NewGuid():N}", customer, -4000))).EnsureSuccessStatusCode();
            Assert.Equal(800, await Owed(pro));
            Assert.True((await pro.GetFromJsonAsync<JsonElement>("/api/pro/promo")).GetProperty("noCommission").GetBoolean());

            // A stopped code takes no new member, by invitation either.
            (await admin.PutAsJsonAsync($"/api/admin/referrals/{proId}/commission", new { noCommission = false })).EnsureSuccessStatusCode();
            (await admin.PutAsJsonAsync($"/api/admin/referrals/{proId}/active", new { isActive = false })).EnsureSuccessStatusCode();
            var (late, _, _) = await AccountAsync();
            await AcceptAsync(pro, late);
            Assert.Null(await ReferredBy(late));
        }
        finally { (await admin.PutAsJsonAsync("/api/admin/referrals/rates", new { subscriptionRatePct = 0, shopRatePct = 0 })).EnsureSuccessStatusCode(); }
    }

    [Theory]
    [InlineData("nutritionniste", true)]
    [InlineData("entraineur", false)]
    public async Task A_nutritionist_starts_without_commission(string practice, bool none)
    {
        var admin = factory.NewClient();
        (await admin.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email = "admin@test.local", password = "AdminPass123" })).EnsureSuccessStatusCode();
        var (_, id, _) = await AccountAsync();
        Guid request = Guid.NewGuid();
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.ProAccessRequests.Add(new ProAccessRequest { Id = request, Name = "Camille Essai", Email = (await db.Users.FirstAsync(u => u.Id == id)).Email!, PracticeType = practice });
            await db.SaveChangesAsync();
        }
        (await admin.PostAsync($"/api/admin/pro-access-requests/{request}/grant", null)).EnsureSuccessStatusCode();
        using var after = factory.Services.CreateScope();
        Assert.Equal(none, (await after.ServiceProvider.GetRequiredService<AppDbContext>().Users.AsNoTracking().FirstAsync(u => u.Id == id)).NoCommission);
    }

    [Theory]
    [InlineData(true, "active")]
    [InlineData(false, "active")]
    [InlineData(true, "past_due")]
    public async Task A_subscription_the_member_already_had_earns_the_pro_nothing(bool byInvitation, string status)
    {
        var admin = factory.NewClient();
        (await admin.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email = "admin@test.local", password = "AdminPass123" })).EnsureSuccessStatusCode();
        (await admin.PutAsJsonAsync("/api/admin/referrals/rates", new { subscriptionRatePct = 20, shopRatePct = 10 })).EnsureSuccessStatusCode();
        try
        {
            var (pro, _, _) = await AccountAsync("Alex Entraîneur");
            var (member, memberId, customer) = await AccountAsync();
            var (had, taken) = ($"sub_{Guid.NewGuid():N}", $"sub_{Guid.NewGuid():N}");
            async Task SetAsync(string id, string state)
            {
                using var scope = factory.Services.CreateScope();
                await scope.ServiceProvider.GetRequiredService<AppDbContext>().Subscriptions.Where(s => s.UserId == memberId)
                    .ExecuteUpdateAsync(u => u.SetProperty(s => s.StripeSubscriptionId, id).SetProperty(s => s.Status, state));
            }
            async Task PaidAsync(long cents, string? subscription, bool shop = false) => (await WebhookAsync(InvoicePaid($"in_{Guid.NewGuid():N}", customer, cents, shop, subscription))).EnsureSuccessStatusCode();
            async Task<long> Owed() => (await pro.GetFromJsonAsync<JsonElement>("/api/pro/promo")).GetProperty("earned").GetProperty("owedCents").GetInt64();
            async Task<JsonElement> Earns() => (await member.GetFromJsonAsync<JsonElement>("/api/account/promo")).GetProperty("earns");

            await SetAsync(had, status);
            if (byInvitation) Assert.True(await AcceptAsync(pro, member)); // announced, for the shop
            else (await member.PostAsJsonAsync("/api/account/promo", new { code = (await pro.GetFromJsonAsync<JsonElement>("/api/pro/promo")).GetProperty("code").GetString() })).EnsureSuccessStatusCode();
            Assert.Equal((false, true), ((await Earns()).GetProperty("subscription").GetBoolean(), (await Earns()).GetProperty("shop").GetBoolean()));

            // Renewals, with or without the subscription on the notice, and a credit: nothing. The shop counts.
            await PaidAsync(7999, had);
            await PaidAsync(7999, null);
            await PaidAsync(-4000, had);
            Assert.Equal(0, await Owed());
            await PaidAsync(5000, null, shop: true);
            Assert.Equal(500, await Owed());

            // It ended, and the member takes a new one: that one counts, even when its payment arrives before Stripe's notice about it.
            await SetAsync(had, "canceled");
            Assert.True((await Earns()).GetProperty("subscription").GetBoolean());
            await PaidAsync(999, taken);
            Assert.Equal(700, await Owed());
            await SetAsync(taken, "active");
            Assert.True((await Earns()).GetProperty("subscription").GetBoolean());
            await PaidAsync(999, null);
            Assert.Equal(900, await Owed());
        }
        finally { (await admin.PutAsJsonAsync("/api/admin/referrals/rates", new { subscriptionRatePct = 0, shopRatePct = 0 })).EnsureSuccessStatusCode(); }
    }

    private static async Task<string> InviteAsync(HttpClient pro)
    {
        var file = await (await pro.PostAsJsonAsync("/api/pro/clients", new { firstName = "Léa", birthDate = "1992-02-02", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain" })).Content.ReadFromJsonAsync<JsonElement>();
        var inv = await (await pro.PostAsJsonAsync($"/api/pro/clients/{file.GetProperty("id").GetString()}/invitation", new { nutrition = true, training = true })).Content.ReadFromJsonAsync<JsonElement>();
        var code = Microsoft.AspNetCore.WebUtilities.QueryHelpers.ParseQuery(new Uri(inv.GetProperty("link").GetString()!).Query)["code"].ToString();
        return code;
    }

    [Fact]
    public async Task Referral_write_failure_leaves_the_invitation_open_for_retry()
    {
        var (pro, proId, _) = await AccountAsync("Test Pro");
        var (member, memberId, _) = await AccountAsync();
        var code = await InviteAsync(pro);
        var url = $"/api/invitations/{code}/accept";
        var consent = new { shareJournal = false, shareSessions = false };
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        // Only this fixture's temporary Postgres database. Existing rows remain valid.
        await db.Database.ExecuteSqlRawAsync("ALTER TABLE \"Referrals\" ADD CONSTRAINT test_fail_referral CHECK (false) NOT VALID");
        try
        {
            var failed = await member.PostAsJsonAsync(url, consent);
            Assert.Equal(HttpStatusCode.InternalServerError, failed.StatusCode);
            Assert.False(await db.ProClientLinks.AnyAsync(l => l.UserId == memberId));
            Assert.False(await db.Referrals.AnyAsync(r => r.UserId == memberId));
            Assert.Equal(HttpStatusCode.OK, (await member.GetAsync($"/api/invitations/{code}")).StatusCode);
        }
        finally
        {
            await db.Database.ExecuteSqlRawAsync("ALTER TABLE \"Referrals\" DROP CONSTRAINT test_fail_referral");
        }

        var attempts = await Task.WhenAll(member.PostAsJsonAsync(url, consent), member.PostAsJsonAsync(url, consent));
        Assert.Single(attempts, a => a.StatusCode == HttpStatusCode.NoContent);
        Assert.Single(attempts, a => a.StatusCode == HttpStatusCode.NotFound);
        Assert.Equal(1, await db.ProClientLinks.CountAsync(l => l.UserId == memberId && l.ProUserId == proId));
        Assert.Equal(1, await db.Referrals.CountAsync(r => r.UserId == memberId && r.ProUserId == proId));
    }
}
