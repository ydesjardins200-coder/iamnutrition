using System.Net.Http.Json;
using IamNutrition.Api.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;

namespace IamNutrition.Api.Email;

/// <summary>Config section "Email". Provider "resend" (https://resend.com) or empty = not configured (nothing is sent).</summary>
public sealed class EmailOptions
{
    public string Provider { get; set; } = "";
    public string ApiKey { get; set; } = "";
    /// <summary>Sender, e.g. "I AM NUTRITION &lt;bonjour@iamnutrition.ca&gt;" (domain verified with the provider).</summary>
    public string From { get; set; } = "";
    public string? ReplyTo { get; set; }
    /// <summary>
    /// The company's name and postal address, printed at the bottom of reminder emails (required by Canada's anti-spam
    /// law for a commercial message). Empty: reminder emails are not sent at all; account emails still are.
    /// </summary>
    public string PostalAddress { get; set; } = "";
    /// <summary>Reminder emails (an abandoned payment or cart) may go out: a provider, and the address the law asks for.</summary>
    public bool CanSendReminders => IsConfigured && !string.IsNullOrWhiteSpace(PostalAddress);
    public bool IsConfigured => Provider.Equals("resend", StringComparison.OrdinalIgnoreCase) && ApiKey.Length > 0 && From.Length > 0;
}

public sealed record EmailMessage(string To, string Subject, string Html, string Text, string Template);

public interface IEmailService
{
    /// <summary>Sends the message. Never throws: a failure is logged (template name only, no address) and returns false.</summary>
    Task<bool> SendAsync(EmailMessage message, CancellationToken ct = default);
}

public sealed class EmailService(HttpClient http, IOptions<EmailOptions> options, ILogger<EmailService> log) : IEmailService
{
    public async Task<bool> SendAsync(EmailMessage m, CancellationToken ct = default)
    {
        var o = options.Value;
        if (!o.IsConfigured)
        {
            log.LogInformation("Courriel non envoyé (fournisseur non configuré) : {Template}", m.Template);
            return false;
        }
        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, "https://api.resend.com/emails")
            {
                Content = JsonContent.Create(new
                {
                    from = o.From,
                    to = new[] { m.To },
                    subject = m.Subject,
                    html = m.Html,
                    text = m.Text,
                    reply_to = string.IsNullOrWhiteSpace(o.ReplyTo) ? null : o.ReplyTo,
                }),
            };
            req.Headers.Authorization = new("Bearer", o.ApiKey);
            using var res = await http.SendAsync(req, ct);
            if (res.IsSuccessStatusCode) return true;
            log.LogWarning("Échec d'envoi du courriel {Template} : HTTP {Status}", m.Template, (int)res.StatusCode);
            return false;
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            log.LogWarning("Échec d'envoi du courriel {Template} : {Error}", m.Template, ex.GetType().Name);
            return false;
        }
    }
}

/// <summary>
/// Hook used by Identity's /api/auth/register: sends the welcome email.
/// (Email confirmation is not required; the confirmation link is not used.)
/// </summary>
public sealed class IdentityEmailSender(IEmailService email, IConfiguration config) : IEmailSender<AppUser>
{
    /// <summary>Welcome email with the confirmation button. The link points to the site (/confirmer-courriel), which calls the API.</summary>
    public Task SendConfirmationLinkAsync(AppUser user, string address, string confirmationLink)
    {
        var q = Microsoft.AspNetCore.WebUtilities.QueryHelpers.ParseQuery(new Uri(System.Net.WebUtility.HtmlDecode(confirmationLink)).Query);
        var link = $"{WebUrl(config)}/confirmer-courriel?userId={Uri.EscapeDataString(q["userId"].ToString())}&code={Uri.EscapeDataString(q["code"].ToString())}";
        return email.SendAsync(EmailTemplates.Welcome(address, WebUrl(config), link));
    }

    public Task SendPasswordResetLinkAsync(AppUser user, string address, string resetLink) =>
        email.SendAsync(EmailTemplates.PasswordReset(address, resetLink));

    public Task SendPasswordResetCodeAsync(AppUser user, string address, string resetCode) => Task.CompletedTask;

    public static string WebUrl(IConfiguration config) => (config["App:WebUrl"] ?? "http://localhost:3000").TrimEnd('/');
}
