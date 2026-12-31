import type { Metadata } from "next";
import Link from "next/link";
import { Fill, LegalDraftNotice } from "@/components/LegalNotice";
import { LegalPage } from "@/components/marketing/LegalPage";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Conditions d'utilisation",
  description: "Les conditions qui encadrent l'utilisation d'I AM NUTRITION et de l'abonnement Premium.",
  alternates: { canonical: "/conditions" },
};

export default function TermsPage() {
  return (
    <LegalPage title="Conditions d'utilisation" current="/conditions" updated={SITE.lastLegalUpdate}>
        <LegalDraftNotice />

        <p>
          Ces conditions forment l&apos;entente entre toi et <Fill v={SITE.legalName} /> pour l&apos;utilisation d&apos;I AM NUTRITION. En
          créant un compte, tu les acceptes.
        </p>

        <h2>Ce que fait le service</h2>
        <p>
          I AM NUTRITION calcule des recommandations nutritionnelles générales à partir des renseignements que tu fournis et t&apos;aide à
          suivre ton alimentation et tes habitudes.
        </p>
        <h2>Ce n&apos;est pas un avis médical</h2>
        <p>
          Les recommandations ne remplacent pas l&apos;avis d&apos;un médecin, d&apos;une nutritionniste ou d&apos;un autre professionnel de
          la santé. Consulte un professionnel avant de modifier ton alimentation si tu as une condition médicale, si tu es enceinte ou
          allaites, si tu prends des médicaments ou si tu as des antécédents de troubles alimentaires.
        </p>

        <h2>Ton compte</h2>
        <ul>
          <li>Tu dois avoir 14 ans ou plus.</li>
          <li>Tu es responsable de la confidentialité de ton mot de passe.</li>
          <li>Les renseignements que tu entres doivent être exacts : les recommandations en dépendent.</li>
        </ul>

        <h2>Abonnement Premium</h2>
        <ul>
          <li>Premium est offert pour 1 mois (9,99 $), 6 mois (49,99 $) ou 12 mois (79,99 $), taxes en sus.</li>
          <li>L&apos;abonnement se renouvelle automatiquement à la fin de chaque période, au prix alors en vigueur. Nous t&apos;avisons de tout changement de prix à l&apos;avance.</li>
          <li>Tu peux annuler en tout temps à partir de la page Abonnement. L&apos;accès Premium reste actif jusqu&apos;à la fin de la période payée.</li>
          <li>Remboursements : <Fill v={SITE.refundPolicy} /></li>
        </ul>

        <h2>Achats à la boutique</h2>
        <ul>
          <li>Les prix sont en dollars canadiens, taxes et livraison en sus. Le total est affiché avant le paiement.</li>
          <li>Livraison et retours : <Fill v={SITE.deliveryPolicy} /></li>
        </ul>

        <h2>Utilisation acceptable</h2>
        <p>
          Tu t&apos;engages à ne pas utiliser le service de façon illégale, à ne pas tenter d&apos;en compromettre la sécurité et, dans la
          communauté, à ne publier aucun contenu haineux, harcelant, trompeur ou qui ne t&apos;appartient pas. Nous pouvons retirer un contenu
          ou suspendre un compte qui ne respecte pas ces règles.
        </p>

        <h2>Propriété intellectuelle</h2>
        <p>
          L&apos;application, ses calculs, ses textes et ses visuels appartiennent à <Fill v={SITE.legalName} />. Tu conserves les droits sur
          le contenu que tu publies, et tu nous permets de l&apos;afficher dans le service.
        </p>

        <h2>Responsabilité</h2>
        <p>
          Nous faisons tout en notre pouvoir pour que le service soit exact et disponible, sans pouvoir garantir qu&apos;il sera exempt
          d&apos;erreurs ou d&apos;interruptions. Dans les limites permises par la loi, notre responsabilité se limite aux montants que tu as
          payés au cours des 12 derniers mois. Rien dans ces conditions ne limite les droits que te donne la <em>Loi sur la protection du
          consommateur</em> du Québec.
        </p>

        <h2>Renseignements personnels</h2>
        <p>Le traitement de tes renseignements est décrit dans notre <Link href="/confidentialite">politique de confidentialité</Link>.</p>

        <h2>Modifications et résiliation</h2>
        <p>
          Nous pouvons modifier ces conditions. Nous t&apos;avisons au moins 30 jours avant un changement important. Tu peux fermer ton compte
          en tout temps.
        </p>

        <h2>Droit applicable</h2>
        <p>Ces conditions sont régies par les lois du Québec et les lois du Canada qui s&apos;y appliquent.</p>

        <h2>Nous joindre</h2>
        <p><Fill v={SITE.legalName} />, <Fill v={SITE.address} />, <Fill v={SITE.phone} />, <Fill v={SITE.email} /></p>
    </LegalPage>
  );
}
