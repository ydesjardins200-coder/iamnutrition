using System.Net;

namespace IamNutrition.Api.Email;

/// <summary>Transactional emails, in Quebec French. Simple HTML (inline styles, tables) + text version.</summary>
public static class EmailTemplates
{
    public static EmailMessage Welcome(string to, string webUrl, string confirmLink) => Build(to, "Bienvenue chez I AM NUTRITION : confirme ton courriel", "welcome",
        "Bienvenue!",
        ["Ton compte est créé. Confirme ton adresse courriel avec le bouton ci-dessous : ça protège ton compte.",
         "Ensuite, complète ton profil en 4 courtes étapes pour obtenir tes besoins en calories, protéines, glucides, lipides, eau et fibres."],
        ("Confirmer mon courriel", confirmLink),
        "Tu reçois ce courriel parce qu'un compte a été créé avec cette adresse. Si ce n'est pas toi, tu peux l'ignorer.");

    public static EmailMessage PasswordReset(string to, string link) => Build(to, "Réinitialise ton mot de passe", "password-reset",
        "Mot de passe oublié?",
        ["Tu as demandé à réinitialiser le mot de passe de ton compte I AM NUTRITION.",
         "Le lien est valide pendant 2 heures et ne peut servir qu'une fois."],
        ("Choisir un nouveau mot de passe", link),
        "Si tu n'as rien demandé, ignore ce courriel : ton mot de passe actuel reste valide.");

    public static EmailMessage ProAccessReceived(string to, string name, string webUrl) => Build(to, "Ta demande d'accès pro est reçue", "pro-access",
        $"Merci, {name}!",
        ["Ta demande d'accès au portail professionnel I AM NUTRITION est bien reçue.",
         "On vérifie ta demande et on t'écrit dès que ton accès est activé. Utilise ce même courriel pour ton compte I AM NUTRITION."],
        ("Découvrir le portail", $"{webUrl}/professionnels"),
        "Tu reçois ce courriel parce que tu as rempli le formulaire de la page Professionnels. Pour retirer ta demande, réponds simplement à ce courriel.");

    public static EmailMessage ProAccessGranted(string to, string name, string webUrl) => Build(to, "Ton accès au portail pro est activé", "pro-granted",
        $"Bienvenue dans le portail pro, {name}!",
        ["Ton accès au portail professionnel I AM NUTRITION est activé.",
         "Connecte-toi avec le courriel de ta demande : tu peux créer tes dossiers clients, remplir les questionnaires, bâtir des plans de repas et suivre les progrès."],
        ("Ouvrir le portail pro", $"{webUrl}/pro"),
        "Tu reçois ce courriel parce qu'un accès professionnel a été activé pour ton compte.");

    public static EmailMessage ProInvitation(string to, string proName, string link, bool nutrition = true, bool training = false) => Build(to, $"{proName} t'invite à lier ton compte I AM NUTRITION", "pro-invitation",
        "Ton professionnel t'invite",
        [$"{proName} t'accompagne avec I AM NUTRITION et t'invite à lier ton compte à ton dossier.",
         $"Une fois lié, tu verras dans l'app {(nutrition && training ? "tes plans de repas, tes entraînements" : training ? "tes entraînements" : "tes plans de repas")} et les recommandations préparés pour toi. Tu choisis ce que ton professionnel voit de ton suivi.",
         "Rien n'est partagé sans ton accord : tu acceptes sur la page de l'invitation, et tu peux retirer ton consentement en tout temps. Le lien est valide 14 jours."],
        ("Voir l'invitation", link),
        "Tu reçois ce courriel parce qu'un professionnel a indiqué cette adresse dans ton dossier. Si tu ne le connais pas, ignore ce courriel.");

    private static string Money(long cents) => (cents / 100m).ToString("N2", System.Globalization.CultureInfo.GetCultureInfo("fr-CA")) + " $";

    /// <summary>The lines and the amounts of an order, and where it goes: a table for the HTML version, plain lines for the text one.</summary>
    private static (string Html, string Text) OrderDetails(IamNutrition.Api.Shop.ShopOrder o)
    {
        static string e(string s) => WebUtility.HtmlEncode(s);
        static string row(string k, string v, bool bold = false) =>
            $"<tr><td style=\"padding:6px 0;font-size:15px;color:#33493f{(bold ? ";font-weight:bold;border-top:1px solid #edf1ec" : "")}\">{e(k)}</td><td align=\"right\" style=\"padding:6px 0;font-size:15px;color:#12372a{(bold ? ";font-weight:bold;border-top:1px solid #edf1ec" : "")}\">{e(v)}</td></tr>";
        var lines = o.Lines.Select(l => l.Qty > 1 ? $"{l.Name} × {l.Qty}" : l.Name).ToList();
        var amounts = new List<(string K, string V)> { ("Sous-total", Money(o.SubtotalCents)), ("Livraison", o.ShippingCents == 0 ? "Gratuite" : Money(o.ShippingCents)) };
        if (o.TaxCents > 0) amounts.Add(("Taxes", Money(o.TaxCents)));
        var a = o.Shipping;
        var address = a is null ? [] : new[] { a.Name, a.Line1, a.Line2, $"{a.City} {a.State} {a.PostalCode}".Trim(), a.Country }.Where(x => !string.IsNullOrWhiteSpace(x)).Select(x => x!).ToArray();
        var html = "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"margin:6px 0 14px\">"
            + string.Concat(lines.Select(l => $"<tr><td colspan=\"2\" style=\"padding:6px 0;font-size:16px;font-weight:bold;color:#12372a\">{e(l)}</td></tr>"))
            + string.Concat(amounts.Select(x => row(x.K, x.V))) + row("Total", Money(o.TotalCents), true) + "</table>"
            + (address.Length == 0 ? "" : $"<p style=\"margin:0 0 14px;font-size:15px;line-height:1.55;color:#33493f\"><strong style=\"color:#12372a\">Livraison à</strong><br>{string.Join("<br>", address.Select(e))}</p>");
        var text = string.Join("\n", lines) + "\n\n" + string.Join("\n", amounts.Select(x => $"{x.K} : {x.V}")) + $"\nTotal : {Money(o.TotalCents)}"
            + (address.Length == 0 ? "" : "\n\nLivraison à\n" + string.Join("\n", address));
        return (html, text);
    }

    /// <summary>To the buyer, once the order is paid: what was ordered, the total, where it goes.</summary>
    public static EmailMessage OrderConfirmation(IamNutrition.Api.Shop.ShopOrder o, string webUrl) => Build(o.Email!, "Ta commande I AM NUTRITION est confirmée", "order-confirmation",
        "Merci pour ta commande!",
        ["Ton paiement est reçu et ta commande est en préparation. Voici le détail."],
        o.ReceiptUrl is { } r ? ("Voir mon reçu", r) : ("Retourner à la boutique", $"{webUrl}/boutique"),
        "Tu reçois ce courriel parce qu'une commande a été passée avec cette adresse sur la boutique I AM NUTRITION. Une question sur ta commande? Réponds simplement à ce courriel.",
        OrderDetails(o));

    /// <summary>To the team, for each paid order: what to ship, and to whom.</summary>
    public static EmailMessage OrderForTeam(string to, IamNutrition.Api.Shop.ShopOrder o, string webUrl) => Build(to, $"Nouvelle commande à expédier : {Money(o.TotalCents)}", "order-team",
        "Nouvelle commande à expédier",
        [$"Une commande de la boutique vient d'être payée{(o.Email is { } m ? $" par {m}" : "")}. Marque-la « Expédiée » dans l'admin une fois le colis parti."],
        ("Ouvrir Admin › Commandes", $"{webUrl}/admin/commandes"),
        "Avis interne envoyé à l'adresse inscrite dans Shop__OrdersEmail.",
        OrderDetails(o));

    /// <summary>What ends a reminder email: how to stop them, and who writes (name and postal address).</summary>
    public sealed record ReminderFooter(string UnsubscribeUrl, string PostalAddress);

    /// <summary>To a member who opened the payment of Premium and left: one reminder, with the way back to the same plan.</summary>
    public static EmailMessage PaymentReminder(string to, string? planLabel, string link, ReminderFooter f) => Build(to, "Ton Premium t'attend", "payment-reminder",
        "Tu y étais presque",
        [$"Tu as commencé à passer à Premium{(planLabel is null ? "" : $" ({planLabel})")}, sans aller au bout. Ton choix est gardé : il te reste à entrer ta carte.",
         "Premium ajoute le plan de repas de la semaine avec sa liste d'épicerie, les plans types ajustés à tes cibles et les programmes d'entraînement. Tu annules quand tu veux."],
        ("Reprendre mon paiement", link),
        "Tu reçois ce rappel parce que tu as un compte I AM NUTRITION et que tu as commencé un paiement. Un seul rappel par paiement commencé.", reminder: f);

    /// <summary>To a member who went to the shop's checkout and left: one reminder.</summary>
    public static EmailMessage CartReminder(string to, string link, ReminderFooter f) => Build(to, "Ta commande t'attend", "cart-reminder",
        "Tu as laissé ta commande en route",
        ["Tu t'es rendu à la caisse de la boutique sans terminer ta commande. Tes produits sont toujours là.",
         "Une question avant de commander? Réponds simplement à ce courriel."],
        ("Retourner à la boutique", link),
        "Tu reçois ce rappel parce que tu as un compte I AM NUTRITION et que tu as commencé une commande. Un seul rappel par commande commencée.", reminder: f);

    /// <summary>The calculator's results, asked for by the visitor on the site. One email; the address is not kept.</summary>
    public static EmailMessage CalculatorResults(string to, IamNutrition.Core.Nutrition.NutritionTargets t, string webUrl)
    {
        static string n(double v) => Math.Round(v).ToString("N0", System.Globalization.CultureInfo.GetCultureInfo("fr-CA"));
        static string e(string s) => WebUtility.HtmlEncode(s);
        var rows = new (string K, string V)[]
        {
            ("Calories par jour", $"{n(t.TargetKcal)} kcal"),
            ("Protéines", $"{n(t.ProteinG.Min)} à {n(t.ProteinG.Max)} g"),
            ("Glucides", $"{n(t.CarbG.Min)} à {n(t.CarbG.Max)} g"),
            ("Lipides", $"{n(t.FatG.Min)} à {n(t.FatG.Max)} g"),
            ("Eau", $"{n(t.WaterCups)} verres"),
            ("Fibres", $"{n(t.FibreG)} g"),
        };
        var html = "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"margin:6px 0 14px\">"
            + string.Concat(rows.Select((r, i) => $"<tr><td style=\"padding:8px 0;font-size:15px;color:#33493f{(i > 0 ? ";border-top:1px solid #edf1ec" : "")}\">{e(r.K)}</td><td align=\"right\" style=\"padding:8px 0;font-size:16px;font-weight:bold;color:#12372a{(i > 0 ? ";border-top:1px solid #edf1ec" : "")}\">{e(r.V)}</td></tr>"))
            + "</table>";
        var text = string.Join("\n", rows.Select(r => $"{r.K} : {r.V}"));
        return Build(to, "Ton bilan I AM NUTRITION", "calculator-results",
            "Voici ton bilan",
            ["Tes besoins quotidiens, calculés à partir de tes réponses au calculateur.",
             "Ces chiffres sont de l'information générale : ils ne remplacent pas l'avis d'un professionnel de la santé."],
            ("Créer mon compte gratuit", $"{webUrl}/inscription"),
            "Tu reçois ce courriel parce que tu as demandé ton bilan sur le calculateur d'I AM NUTRITION. C'est le seul : nous ne gardons pas ton adresse.",
            (html, text));
    }

    private static EmailMessage Build(string to, string subject, string template, string title, string[] paragraphs, (string Label, string Url) cta, string footer, (string Html, string Text)? details = null, ReminderFooter? reminder = null)
    {
        static string e(string s) => WebUtility.HtmlEncode(s);
        // A reminder ends with the way to stop them and the sender's postal address (Canada's anti-spam law).
        var stopHtml = reminder is null ? "" : $"<br><a href=\"{e(reminder.UnsubscribeUrl)}\" style=\"color:#6b7d74\">Ne plus recevoir ces rappels</a><br>{e(reminder.PostalAddress)}";
        var stopText = reminder is null ? "" : $"\n\nNe plus recevoir ces rappels : {reminder.UnsubscribeUrl}\n{reminder.PostalAddress}";
        var ps = string.Concat(paragraphs.Select(p => $"<p style=\"margin:0 0 14px;font-size:16px;line-height:1.55;color:#33493f\">{e(p)}</p>"));
        var html = $"""
<!doctype html>
<html lang="fr-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{e(subject)}</title></head>
<body style="margin:0;background:#f4f7f1;font-family:Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f7f1;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:20px;overflow:hidden">
<tr><td style="background:#12372a;padding:22px 28px;color:#ffffff;font-size:20px;font-weight:bold;letter-spacing:.5px">I AM NUTRITION</td></tr>
<tr><td style="padding:30px 28px 10px">
<h1 style="margin:0 0 16px;font-size:26px;line-height:1.2;color:#12372a">{e(title)}</h1>
{ps}
{details?.Html}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 8px"><tr><td style="border-radius:999px;background:#3e8e41">
<a href="{e(cta.Url)}" style="display:inline-block;padding:14px 26px;color:#ffffff;font-size:16px;font-weight:bold;text-decoration:none">{e(cta.Label)}</a>
</td></tr></table>
<p style="margin:14px 0 0;font-size:13px;line-height:1.5;color:#6b7d74">Si le bouton ne fonctionne pas, copie ce lien dans ton navigateur :<br><span style="word-break:break-all">{e(cta.Url)}</span></p>
</td></tr>
<tr><td style="padding:20px 28px 26px;font-size:12px;line-height:1.5;color:#8a9a92;border-top:1px solid #edf1ec">{e(footer)}{stopHtml}<br>I AM NUTRITION · Conçu au Québec</td></tr>
</table></td></tr></table></body></html>
""";
        var text = $"{title}\n\n{string.Join("\n\n", paragraphs)}\n\n{(details is { } d ? d.Text + "\n\n" : "")}{cta.Label} : {cta.Url}\n\n{footer}{stopText}\n\nI AM NUTRITION · Conçu au Québec";
        return new EmailMessage(to, subject, html, text, template);
    }
}
