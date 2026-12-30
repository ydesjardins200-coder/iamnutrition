# Business rules

What the product promises and charges. When this file and the code disagree, say so in a hand-off note: one of
the two is wrong, and Yan decides which.

## Plans and prices

| Plan | Price (CAD, taxes extra) | Stripe |
|---|---|---|
| Gratuit | 0 $ | none |
| Premium, 1 mois | 9,99 $ | recurring monthly |
| Premium, 6 mois | 49,99 $ (8,33 $ a month) | recurring every 6 months |
| Premium, 12 mois | 79,99 $ (6,67 $ a month), « Meilleur choix », preselected | recurring yearly |

- Prices are shown from `web/src/lib/format.ts` (`PLANS`); Stripe is the authority on what is charged.
- No Premium trial. No promo-code field at the checkout.
- Cancellation takes effect at the end of the paid period, through the Stripe customer portal, with a reason.
- A declined renewal: Premium stops, Stripe tries the card again by itself, and the member is asked to update the card in the
  portal. A second subscription is refused (it would be charged on top of the first).
- Deleting an account: refused while a subscription runs and is not cancelled. Otherwise whatever is left in Stripe is ended at once,
  even with paid days remaining (the page says so): a cancellation "at the end of the period" could still be undone and would charge
  someone without an account. Unpaid invoices are voided. If Stripe does not confirm, nothing is deleted.
- Taxes are not collected yet (`Stripe__AutomaticTax=false`). GST and QST come with the live account.
- Add-ons (plans 5 $, recipes 10 $) were mentioned and are **not decided**.

## Invitations to Premium (B-26)

- Off until Yan turns them on (Admin › Forfaits). A card on the member's Today page, never a window, never in the meal entry.
- At most one at a time, 3 days between two, each on 2 days at most. Followed or closed: it never comes back. Two refusals: 30 days
  of silence. « Ne plus me proposer » stops them all; Compte brings them back.
- Never for someone with Premium in any way, the team, or a member whose renewal waits for a card. Only about a feature that is locked.

## Free or Premium

Set in Admin › Forfaits, per feature, with a daily limit where it applies. Defaults in
`api/src/IamNutrition.Api/Auth/Features.cs`:

| Feature (code) | Default | Daily limit |
|---|---|---|
| Photo du repas, photo de l'étiquette (`meal-photo`) | Premium | 20 |
| Repas en une phrase (`sentence`) | Premium | 40 |
| Que cuisiner ? (`recipe-ideas`) | Premium | 10 |
| Suivre un plan type (`plan-templates`) | Premium | none |
| Mes plans de repas (`meal-plans`) | Premium | none |
| Vitamines et minéraux (`micronutrients`) | Premium (Dominic, 3 December 2026) | none |
| Programmes d'entraînement (`training-programs`) | Premium; a program marked free stays open to all | none |
| Mes plans d'entraînement (`training-plans`) | Free | none |
| Séance guidée (`guided-session`) | Premium (Yan, 29 December 2026); noting a session by hand stays free | none |
| Plan préparé par un professionnel (`pro-plans`) | Premium (Yan, 29 December 2026) | none |
| Progression par exercice (`exercise-progress`) | Premium (new, set by Claude: to be confirmed by Yan); sessions noted stay visible day by day, free | none |

Everything else is open to all: journal, barcode scan, targets, habits, weight, progress, badges, weekly story,
exercises, recipes, shop. The web checks with `can(me, code)`; the API enforces it. A locked feature links to
the subscription page, which names the feature and returns there after payment.

## Members

- Adults only (18 and over). Health check at the first profile: yes or no questions, kept with a date and the
  acceptance of the legal notice.
- Without a training plan, the day's movement goal is 30 minutes, walking ideally (Dominic).
- First week (B-27): one suggestion a day on Aujourd'hui, following what the member really did (`FirstWeek.Next`). No Premium sales in it, no reminder sent, no reproach for a missed day.
- Streak: a day counts when a meal is logged or the member moves; one missed day a week is forgiven.
- Tester accounts (Admin › Membres) are left out of the admin's counts.

## Roles

`admin` (everything), `content` (recipes, plan templates, exercises and programs: Dominic's role), `pro`
(the pro portal: clients who consented, plans, notes, recommended supplements). A member is a user without a role.

One API and one database serve members and pros (Yan, 29 December 2026). This replaces the two backends discussed with
Dominic on 1 December. What separates them: roles, each pro's own client files, and the client's consent.

## A pro and their client (Yan, 29 December 2026)

- For each client, the pro chooses in the invitation: nutrition, training, or both. It can change later.
- The client accepts, then chooses what to share: the journal (with weigh-ins and habits) and the training sessions are two
  separate consents, never ticked in advance, each changed at any time. Sharing nothing is allowed: the plans still arrive.
- A plan prepared by a pro needs Premium to be followed (`pro-plans`). Seeing that it is ready, by whom and its size is free.
- The training plan stays the pro's: the client follows it live and cannot change it. It shows once the pro sends it, and goes
  when the link ends. What the client noted stays theirs.
- Pros write their own plans (nutrition, training or both) and share each with the clients they want. Each client gets a copy, and only
  the side they are followed for; changing the plan or one copy never changes the other copies. The team cannot open a pro's plans.
- How an exercise felt (easy, right, too hard, and a word) is asked only for a pro's plan, while the client shares their sessions
  with that pro. The pro sees « À regarder »: too hard or easy twice in a row, the same best set over 4 sessions and 2 weeks, or
  a week with at least 2 days missed. The app proposes a change (a step of 5 lb or 2.5 kg, about a tenth less when too hard);
  nothing changes until the pro chooses. The thresholds are ours, to be confirmed by Dominic (`ProFollowUp.cs`, `followUp.ts`).
- Accepting a pro's invitation refers the member to that pro, like the pro's code. Set once: a member already referred keeps their
  pro, and ending the link changes nothing. The member is told, before accepting, that the pro may earn a commission.
- A pro earns nothing on a Premium subscription the member already had when they were referred, by invitation or by code (Yan,
  29 December 2026). That subscription never counts, renewals and plan changes included; shop orders do, and so does a new
  subscription taken later, once that one has ended.
- Some professional orders forbid commissions (dietitians: article 60 of their code of ethics, 2025). A pro can be set
  « sans ristourne » in Admin › Ristournes: nothing new is credited, and invitations refer nobody to them. It is the starting
  setting for « nutritionniste » when the access is granted. To be reviewed by the lawyer.

## Professionals, promo codes, commissions

- A pro has a promo code and a sign-up link. A member who signs up with it is counted for that pro.
- Two commission rates, set by the admin: subscriptions and shop. Both are 0 by default, so nothing is credited
  until Yan sets them.
- A refund takes the commission back in proportion, whether it is made in the admin or in Stripe. If the pro was
  already paid, the amount is taken off the next payout. The lines are never edited: a refund adds a negative one.
- Moving to a shorter plan gives the member a credit that pays the next invoices. The credit counts as a negative
  commission, so the total stays on what the member really paid.
- The member gets no discount from the code for now (open question).

## Shop

- Products, prices, formats and photos come from Admin › Boutique. A product without a price shows « Prix à
  venir » and cannot be bought.
- Shipping to Canada only. Shipping fee and free-shipping threshold are settings. At most 10 of an item per order.
- No account needed on the public site. Members can buy in one click with the card and address Stripe keeps.
- Orders are not copied into our database: Stripe holds them; the shipped date is a note on the payment.
- **No health claim** on a product, anywhere. Supplement timing shown on the home page is marked « exemple ».
- A product has its own page (`/boutique/{id}`) only when the team wrote a description **and** switched the page on
  (Admin › Boutique › Modifier). Otherwise: no link, « not found », not in the site map. Ingredients, directions and
  warnings are copied from the label. No health claim in the description.

## Testimonials

- Real people only, with their written consent, entered in Admin › Témoignages (admin or content role). Publishing
  requires confirming the consent; withdrawn consent means deleting it. No star rating, nothing invented.
- The home page shows nothing while none is published.

## Advertising

Two spaces in the member app (Today, Journal). Internal tips are marked « Conseil », an advertiser's ad
« Commandité », shown only after approval. Views and clicks are counted without personal data. Pricing for
advertisers is not decided.

## Communication

- No email leaves production today. When Yan activates Resend: welcome, password reset, pro invitations, order
  confirmation, calculator results on request. Reminders for an abandoned payment or cart go to members only,
  once a week at most, never after a payment, and need the company's postal address in the footer.
- Push notifications (installed app): meals, weekly weigh-in, water, plan, weekly recap, news. The text stays
  neutral: never a weight or a health detail.
- Audience measurement only after consent, and never inside the app, the pro portal or the admin.

## Words

- The site says « la méthode I AM NUTRITION », never Dominic's name.
- Not a medical service: the legal notice is accepted at the first profile, and the app sends people to a
  professional instead of adapting a plan to a disease.
