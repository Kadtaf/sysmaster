import type { Metadata } from 'next';
import Link from 'next/link';
import { ERASURE_GRACE_DAYS, RETENTION_DAYS } from '@sysmaster/contracts';
import { Card, CardTitle } from '@/components/ui/card';
import { getI18n } from '@/i18n/server';
import { legalName, privacyContact } from '@/lib/site-info';
import { PrivacyPolicyEn } from './policy-en';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.privacyPolicy.title };
}
// Identité de l'éditeur lue à chaque requête : elle se renseigne au déploiement, sans reconstruire l'image.
export const dynamic = 'force-dynamic';

const years = (days: number) => (days % 365 === 0 ? `${days / 365} an${days >= 730 ? 's' : ''}` : `${Math.round(days / 30)} mois`);

const retention: [string, string][] = [
  ['Commandes de licence jamais payées', `${Math.round(RETENTION_DAYS.unpaidSeatOrders / 30)} mois`],
  ['Compte, progression, labs, examens, certificats', 'Tant que le compte existe, puis effacement sur demande'],
  ['Conversations avec l’assistant', `${years(RETENTION_DAYS.assistantConversations)} sans nouveau message`],
  ['Sessions de diagnostic (descriptions, journaux collés)', years(RETENTION_DAYS.diagnosticSessions)],
  ['Commandes tapées dans les labs', `${years(RETENTION_DAYS.labTranscripts)} après la fin du lab`],
  ['Signaux d’intégrité des examens (changements d’onglet, collages)', `${years(RETENTION_DAYS.examIntegrity)} après l’examen`],
  ['Notifications lues', years(RETENTION_DAYS.readNotifications)],
  ['Invitations à une organisation (acceptées, annulées ou expirées)', years(RETENTION_DAYS.organizationInvitations)],
  ['Trace des e-mails de notification envoyés', years(RETENTION_DAYS.notificationEmails)],
  ['Trace des notifications envoyées sur téléphone', years(RETENTION_DAYS.pushNotifications)],
  ['Téléphone enregistré pour les notifications', `${years(RETENTION_DAYS.pushDevices)} sans nouvelles de l’application, ou jusqu’à ce que vous les coupiez`],
  ['Journal d’audit (publications, révocations, actions d’administration)', years(RETENTION_DAYS.auditLog)],
  ['Factures, achats d’examens, commandes de licence, commissions et versements d’affiliation, ventes et versements de la marketplace (pièces comptables)', `${years(RETENTION_DAYS.billingRecords)}, même après la suppression du compte`],
];

export default async function PrivacyPage() {
  const { locale } = await getI18n();
  // Tant qu'elle manque (docs/08 §RGPD), la page le dit.
  if (locale === 'en') {
    return (
      <PrivacyPolicyEn
        editor={legalName() ?? '[publisher’s legal name and address to be provided]'}
        contact={privacyContact() ?? '[GDPR contact address to be provided]'}
      />
    );
  }
  const editor = legalName() ?? '[raison sociale et adresse de l’éditeur à renseigner]';
  const contact = privacyContact() ?? '[adresse de contact RGPD à renseigner]';
  return (
    <article className="prose-sm max-w-3xl space-y-6">
      <h1 className="text-3xl font-bold">Confidentialité et données personnelles</h1>
      <p className="text-muted-foreground">
        Cette page explique quelles données SysMaster traite, pourquoi, combien de temps, et comment exercer vos droits
        (règlement général sur la protection des données, RGPD).
      </p>

      <Card>
        <CardTitle>Responsable du traitement</CardTitle>
        <p className="mt-2 text-sm">{editor}</p>
        <p className="mt-1 text-sm">Contact pour toute question sur vos données : {contact}</p>
      </Card>

      <Card>
        <CardTitle>Données traitées et finalités</CardTitle>
        <ul className="mt-2 list-disc space-y-2 pl-5 text-sm">
          <li><strong>Compte</strong> (e-mail, nom affiché, rôles) : vous identifier et sécuriser l’accès. Base légale : exécution du service.</li>
          <li><strong>Apprentissage</strong> (parcours, leçons, quiz, tests de positionnement, labs, examens, certificats) : suivre votre progression et délivrer des certificats vérifiables. Base légale : exécution du service.</li>
          <li><strong>Passeport public de compétences</strong>, seulement si vous l’activez : votre nom, vos certificats valides et leurs compétences deviennent visibles par toute personne qui a le lien. Vous le désactivez à tout moment depuis « Mes certifications ». Base légale : consentement.</li>
          <li><strong>Assistant et diagnostic</strong> (questions, descriptions, journaux collés) : vous répondre. Ne collez pas de mots de passe ni de données de tiers. Base légale : exécution du service. Si vous indiquez quelle piste a résolu un problème, ce retour sert aussi, sous forme de comptages sans votre nom ni votre description, à améliorer le moteur de diagnostic ; il est facultatif, modifiable pendant 30 jours, et suit la durée de conservation du diagnostic.</li>
          <li><strong>Communauté</strong> (sujets, réponses, messages de groupe et de mentorat, signalements) : permettre l’entraide et la modérer. Base légale : exécution du service et intérêt légitime (modération).</li>
          <li><strong>Paiement</strong> (offre souscrite, factures, examens achetés, codes promo utilisés, montants) : encaisser et tenir la comptabilité. Base légale : exécution du contrat et obligation légale (conservation des pièces comptables).</li>
          <li>
            <strong>Affiliation</strong>, si vous rejoignez le programme : votre code, votre taux de commission, le nombre de vos
            filleuls, vos commissions et vos versements, pour calculer et payer ce qui vous est dû. Vos coordonnées bancaires et
            d’identité sont saisies chez Stripe (Stripe Connect), jamais chez SysMaster. Si vous acceptez une invitation, nous
            gardons le code de l’affilié qui vous a invité ; il ne voit jamais votre nom, votre adresse ni votre activité, seulement
            un nombre de filleuls et ses commissions. Base légale : exécution du contrat (programme d’affiliation) et obligation
            légale (pièces comptables). À la suppression du compte, le programme est fermé et les commissions pas encore versées
            sont annulées.
          </li>
          <li>
            <strong>Marketplace</strong> : si vous achetez un cours, un lab ou un pack d’exercices, la commande (contenu acheté, montant, date, votre demande d’accès immédiat
            qui vaut renoncement au droit de rétractation) et votre accès ; le vendeur ne voit jamais votre nom. Si vous vendez, vos
            cours, labs et exercices en vente, vos ventes (sans l’identité des acheteurs), vos gains et vos versements ; votre identité et vos coordonnées
            bancaires sont saisies chez Stripe (Stripe Connect). La loi oblige la plateforme à déclarer chaque année à l’administration
            fiscale les ventes de chaque vendeur et son identité (directive européenne 2021/514, dite DAC7) et à en garder la trace dix
            ans : le lien avec votre compte Stripe est conservé dans ce but, même après la suppression de votre compte. Base légale :
            exécution du contrat (achat, conditions de vente) et obligation légale (comptabilité, déclaration DAC7). À la suppression
            du compte, vos contenus quittent la vente (les acheteurs gardent leur accès) et les gains pas encore versés sont annulés.
          </li>
          <li><strong>Sécurité</strong> (journal d’audit, signaux d’intégrité des examens) : prévenir la fraude et les abus. Base légale : intérêt légitime.</li>
          <li>
            <strong>Organisations</strong> (licence d’entreprise, d’école ou de centre de formation) : quand vous acceptez une invitation ou rejoignez
            celle de votre établissement par votre adresse professionnelle, les gestionnaires et formateurs de l’organisation voient votre nom, votre adresse e-mail (gestionnaires seulement) et votre
            progression : niveau, XP, leçons, labs résolus, parcours et certifications valides. Ils ne voient jamais vos conversations
            avec l’assistant, vos diagnostics ni vos messages privés. Vous pouvez quitter l’organisation à tout moment. Base légale :
            exécution du contrat passé avec votre organisation et intérêt légitime de celle-ci à suivre la formation qu’elle finance.
            Si vous achetez une licence en ligne, la commande (organisation, nombre de sièges, montant, dates) est gardée dix ans
            comme pièce comptable ; une commande jamais payée est effacée après 90 jours.
          </li>
        </ul>
        <p className="mt-3 text-sm">
          Vos données ne sont ni vendues ni utilisées pour entraîner un modèle d’intelligence artificielle.
        </p>
      </Card>

      <Card>
        <CardTitle>Destinataires et sous-traitants</CardTitle>
        <ul className="mt-2 list-disc space-y-2 pl-5 text-sm">
          <li>L’authentification est assurée par notre propre serveur Keycloak.</li>
          <li>
            Les e-mails de notification passent par notre prestataire d’envoi, qui reçoit votre adresse et le texte court de la
            notification, rien d’autre. Chaque e-mail contient un lien pour ne plus recevoir ce type d’e-mail.
          </li>
          <li>
            Si vous activez les notifications dans l’application mobile, elles passent par le service de notifications d’Expo,
            puis par Apple ou Google selon votre téléphone. Ils reçoivent un identifiant technique de l’application sur votre
            téléphone et le titre de la notification (par exemple « Nouvelle réponse à votre sujet »), jamais votre nom, votre
            adresse ni le contenu d’un message. Ces services peuvent traiter ces données hors de l’Union européenne, dans le
            cadre de clauses contractuelles types.
          </li>
          <li>
            Quand l’assistant utilise un modèle d’IA externe (Anthropic, Claude), le texte de votre question et les extraits de
            documentation utiles lui sont transmis, sans votre nom ni votre e-mail. Si vous demandez au diagnostic de faire lire
            une capture d’écran par l’IA, l’image lui est aussi transmise, sans ses métadonnées ; SysMaster ne la conserve pas.
            La lecture d’une capture sans l’IA se fait dans votre navigateur et n’envoie rien. Anthropic peut traiter ces
            données hors de l’Union européenne, dans le cadre de clauses contractuelles types.
          </li>
          <li>
            Le paiement passe par Stripe, qui recueille vos coordonnées de paiement : SysMaster ne voit jamais votre numéro de
            carte et ne transmet à Stripe que l’identifiant interne de votre compte. Stripe peut traiter ces données hors de
            l’Union européenne, dans le cadre de clauses contractuelles types, et conserve ses propres obligations comptables.
          </li>
        </ul>
      </Card>

      <Card>
        <CardTitle>Durées de conservation</CardTitle>
        <table className="mt-3 w-full text-left text-sm">
          <tbody>
            {retention.map(([what, how]) => (
              <tr key={what} className="border-t">
                <td className="py-2 pr-4">{what}</td>
                <td className="py-2 text-muted-foreground">{how}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-sm text-muted-foreground">Ces durées sont appliquées automatiquement, chaque heure.</p>
      </Card>

      <Card>
        <CardTitle>Vos droits</CardTitle>
        <ul className="mt-2 list-disc space-y-2 pl-5 text-sm">
          <li>
            <strong>Accès et portabilité</strong> : téléchargez toutes vos données en un fichier depuis{' '}
            <Link href="/compte" className="link">Mon compte</Link>.
          </li>
          <li>
            <strong>Effacement</strong> : demandez la suppression depuis Mon compte. Elle est exécutée {ERASURE_GRACE_DAYS} jours plus
            tard, et vous pouvez l’annuler d’ici là. Vos sujets et réponses publics restent, signés « Compte supprimé », pour ne pas
            casser les discussions ; écrivez-nous avant si vous voulez qu’ils soient retirés eux aussi. Un abonnement en cours est
            résilié ce jour-là, une tentative d’examen payée mais pas utilisée est remboursée, et les factures sont gardées le
            temps imposé par la loi.
          </li>
          <li><strong>Rectification</strong> : votre nom et votre e-mail se modifient dans l’espace sécurité du compte.</li>
          <li><strong>Opposition, limitation, questions</strong> : écrivez à {contact}.</li>
          <li>
            <strong>Réclamation</strong> : vous pouvez saisir la CNIL (
            <a href="https://www.cnil.fr/fr/plaintes" className="link" rel="noopener noreferrer">cnil.fr/fr/plaintes</a>).
          </li>
        </ul>
      </Card>

      <Card>
        <CardTitle>Cookies</CardTitle>
        <p className="mt-2 text-sm">
          SysMaster n’utilise que les cookies strictement nécessaires : la connexion (session et protection contre la
          falsification de requêtes) et, si vous changez la langue de l’interface, ce choix (un an). Aucun cookie de mesure d’audience ni de publicité : aucun consentement n’est donc
          demandé.
        </p>
      </Card>

      <Card>
        <CardTitle>Application mobile</CardTitle>
        <p className="mt-2 text-sm">
          L’application Android et iOS utilise la même connexion et le même compte que le site. Sur le téléphone, elle garde
          seulement le jeton qui maintient votre connexion, dans le trousseau sécurisé du système, et les parcours, leçons et
          fiches que vous avez consultés, pour les relire sans réseau (avec l’état de vos leçons). Votre profil et votre tableau de bord ne sont pas copiés sur
          l’appareil. Les notifications sur le téléphone ne sont activées que si vous le demandez, dans l’onglet Compte, et se
          coupent au même endroit ou à la déconnexion. Le diagnostic et l’assistant y fonctionnent comme sur le site : vos descriptions, journaux et questions
          sont envoyés au serveur et conservés selon les durées ci-dessus, mais jamais copiés sur le téléphone. La déconnexion
          efface ces deux éléments ; vous pouvez aussi effacer les contenus depuis l’onglet Compte.
          L’application ne contient aucun outil de mesure d’audience ni de publicité.
        </p>
      </Card>

      <Card>
        <CardTitle>Application de bureau</CardTitle>
        <p className="mt-2 text-sm">
          L’application pour Windows, macOS et Linux affiche le site dans une fenêtre, avec le même compte. Elle ajoute une seule
          fonction : dans le diagnostic, « Lire l’état de cette machine », toujours à votre demande et après une confirmation du
          système. Elle lit, sans rien modifier, les services en échec, les erreurs récentes des journaux, l’espace disque, la
          mémoire et le réseau. Votre nom de compte, le nom de la machine, les adresses MAC, les e-mails et les secrets repérés
          sont masqués, puis le résultat s’affiche dans la page : rien n’est envoyé tant que vous ne l’avez pas relu, choisi
          partie par partie, puis analysé. Ce que vous envoyez est traité comme un journal collé, avec la même durée de
          conservation. L’application ne garde rien sur l’ordinateur en dehors de votre session, et ne contient aucun outil de
          mesure d’audience.
        </p>
      </Card>
    </article>
  );
}
