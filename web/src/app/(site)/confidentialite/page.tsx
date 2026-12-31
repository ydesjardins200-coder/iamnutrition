import type { Metadata } from "next";
import { Fill, LegalDraftNotice } from "@/components/LegalNotice";
import { LegalPage } from "@/components/marketing/LegalPage";
import { SITE } from "@/lib/site";
import { MEASURE_ON } from "@/lib/measure";

export const metadata: Metadata = {
  title: "Politique de confidentialité",
  description: "Comment I AM NUTRITION recueille, utilise et protège tes renseignements personnels, conformément à la Loi 25.",
  alternates: { canonical: "/confidentialite" },
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Politique de confidentialité" current="/confidentialite" updated={SITE.lastLegalUpdate}>
        <LegalDraftNotice />

        <p>
          Cette politique explique quels renseignements personnels <Fill v={SITE.legalName} /> (« nous ») recueille quand tu utilises
          I AM NUTRITION, pourquoi, avec qui ils sont partagés et comment tu peux exercer tes droits. Elle s&apos;applique au site web et à
          l&apos;application. Elle respecte la <em>Loi sur la protection des renseignements personnels dans le secteur privé</em> du Québec
          (Loi 25) et la loi fédérale applicable.
        </p>

        <h2>Responsable de la protection des renseignements personnels</h2>
        <p>
          <Fill v={SITE.privacyOfficer} />, <Fill v={SITE.address} />, <Fill v={SITE.email} />. Cette personne répond à tes questions et
          traite tes demandes d&apos;accès, de rectification ou de suppression.
        </p>

        <h2>Ce que nous recueillons</h2>
        <h3>Ton compte</h3>
        <ul><li>Ton adresse courriel et ton mot de passe (conservé seulement sous forme chiffrée).</li></ul>
        <h3>Ton profil et ton suivi</h3>
        <ul>
          <li>Ton prénom, ta date de naissance, ton sexe, ta taille, ton poids et ton niveau d&apos;activité.</li>
          <li>Ton objectif, tes exercices, ton journal alimentaire, ton suivi de poids et tes habitudes.</li>
          <li>Si tu le veux : où et comment tu aimes bouger, et les styles de cuisine qui t&apos;intéressent. Toi seul les vois, et tu peux les effacer dans ton profil.</li>
        </ul>
        <p>
          Ces renseignements touchent ta santé et sont considérés comme <strong>sensibles</strong>. Nous les recueillons seulement avec ton
          consentement explicite, donné quand tu crées ton profil.
        </p>
        <h3>Le paiement</h3>
        <p>
          Les paiements sont traités par Stripe. Nous ne voyons ni ne conservons ton numéro de carte. Nous gardons seulement l&apos;état de ton
          abonnement (forfait, date de renouvellement).
        </p>
        <h3>Les témoins (cookies)</h3>
        {MEASURE_ON ? (
          <p>
            Un témoin essentiel garde ta session ouverte. Les autres sont éteints par défaut : avec ton accord seulement (le bandeau du site, ou
            le lien « Témoins » au bas des pages pour changer d&apos;idée), des outils de Google mesurent les pages vues du site public et les
            étapes d&apos;un achat, et, si tu l&apos;acceptes aussi, l&apos;effet de nos annonces. Ces outils ne reçoivent ni ton nom ni ton courriel, et
            ne sont jamais chargés dans ton espace membre, là où se trouvent tes données de santé.
          </p>
        ) : (
          <p>
            Nous utilisons un seul témoin essentiel, qui garde ta session ouverte. Nous n&apos;utilisons aucun témoin publicitaire ni de pistage
            par des tiers. Si nous ajoutons un outil de mesure d&apos;audience, nous te demanderons ton consentement d&apos;abord.
          </p>
        )}
        <h3>Ce qui reste sur ton appareil</h3>
        <p>
          Pour que tu puisses voir ta journée et noter un repas sans Internet, l&apos;application garde sur ton appareil, dans ton navigateur
          seulement : ton prénom et ton forfait, ta dernière journée consultée (les aliments notés et tes cibles), les aliments que tu as déjà
          vus, les repas notés sans réseau en attente d&apos;envoi, et ta séance guidée en cours (séries, répétitions et charges). Tout est effacé quand tu te déconnectes ou si un autre compte se connecte
          sur le même appareil. Ton poids, tes habitudes et tes plans ne sont pas gardés sur l&apos;appareil. Sur un appareil partagé,
          déconnecte-toi après usage.
        </p>

        <h2>Pourquoi nous les utilisons</h2>
        <ul>
          <li>Calculer tes besoins nutritionnels et bâtir tes plans de repas.</li>
          <li>Afficher ton suivi et tes progrès.</li>
          <li>Gérer ton compte et ton abonnement.</li>
          <li>Répondre à tes demandes et assurer la sécurité du service.</li>
        </ul>
        <p>Nous ne vendons jamais tes renseignements et ne les utilisons pas pour de la publicité ciblée.</p>

        <h2>Avec qui nous les partageons</h2>
        <p>Nous faisons appel à des fournisseurs qui traitent des renseignements pour nous, selon nos instructions et par contrat :</p>
        <ul>
          <li><strong>Railway</strong> : hébergement de l&apos;application et de la base de données (États-Unis).</li>
          <li><strong>Netlify</strong> : hébergement du site web (États-Unis).</li>
          <li><strong>Stripe</strong> : traitement des paiements.</li>
          <li>
            <strong>Anthropic</strong> : analyse par intelligence artificielle (États-Unis), seulement quand tu utilises une de ces fonctions.
            Il reçoit ta photo de repas ou d&apos;étiquette, la phrase qui décrit ton repas, ou les aliments à utiliser et les calories et
            protéines visées quand tu demandes des idées de recettes. Nous n&apos;envoyons ni ton nom, ni ton courriel, ni ton poids. Tes photos partent
            seulement avec ton consentement, que tu retires en tout temps dans Compte, et nous ne les gardons pas. Anthropic efface ce qu&apos;il
            reçoit dans les 30 jours, sauf si la loi ou la sécurité de son service l&apos;exige, et ne s&apos;en sert pas pour entraîner ses modèles.
          </li>
        </ul>
        <p>
          Certains de ces fournisseurs sont situés à l&apos;extérieur du Québec. Avant de leur communiquer des renseignements, nous
          évaluons les facteurs relatifs à la vie privée et nous nous assurons que les renseignements bénéficient d&apos;une protection
          adéquate (chiffrement en transit et au repos, engagements contractuels).
        </p>
        <p>
          Si tu utilises l&apos;app avec un professionnel (par exemple un kinésiologue), ce professionnel voit les renseignements de ton dossier.
          Il voit ton journal et tes pesées, ou tes séances d&apos;entraînement (exercices, charges et ce que tu en dis), seulement si tu l&apos;acceptes. Ce sont deux choix séparés, que tu changes en tout temps dans Compte.
          Nous ne partageons rien d&apos;autre sans ton consentement, sauf si la loi l&apos;exige.
        </p>

        <h2>Combien de temps nous les gardons</h2>
        <p>
          Tant que ton compte est actif. Si tu supprimes ton compte, tes renseignements sont détruits ou anonymisés dans un délai de 30 jours,
          sauf ceux que nous devons garder pour des raisons légales (par exemple les factures, pendant la durée exigée par les lois fiscales).
        </p>

        <h2>Tes droits</h2>
        <ul>
          <li>Accéder à tes renseignements et en obtenir une copie dans un format technologique structuré et couramment utilisé.</li>
          <li>Faire corriger des renseignements inexacts.</li>
          <li>Retirer ton consentement et supprimer ton compte.</li>
          <li>Être informé de toute décision fondée exclusivement sur un traitement automatisé.</li>
        </ul>
        <p>
          Écris au responsable de la protection des renseignements personnels pour exercer ces droits. Nous répondons dans les 30 jours. Si tu
          n&apos;es pas satisfait de notre réponse, tu peux t&apos;adresser à la Commission d&apos;accès à l&apos;information du Québec.
        </p>

        <h2>Sécurité</h2>
        <p>
          Les communications sont chiffrées (HTTPS). Les mots de passe sont hachés. L&apos;accès aux données est limité aux personnes qui en ont
          besoin. En cas d&apos;incident de confidentialité présentant un risque de préjudice sérieux, nous t&apos;aviserons, ainsi que la
          Commission d&apos;accès à l&apos;information.
        </p>

        <h2>Âge minimum</h2>
        <p>
          I AM NUTRITION s&apos;adresse aux personnes de 14 ans et plus. Une personne de moins de 14 ans ne peut pas créer de compte.
        </p>

        <h2>Modifications</h2>
        <p>
          Si nous modifions cette politique de façon importante, nous t&apos;en informerons par courriel ou dans l&apos;application avant
          l&apos;entrée en vigueur des changements.
        </p>
    </LegalPage>
  );
}
