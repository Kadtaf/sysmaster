import Link from 'next/link';
import { ERASURE_GRACE_DAYS, RETENTION_DAYS } from '@sysmaster/contracts';
import { Card, CardTitle } from '@/components/ui/card';

/**
 * Politique de confidentialité en anglais. Traduction de la version française (page.tsx), qui fait
 * foi : toute modification de l'une se reporte dans l'autre. Les durées viennent des mêmes constantes.
 */
const years = (days: number) =>
  days % 365 === 0 ? `${days / 365} year${days >= 730 ? 's' : ''}` : `${Math.round(days / 30)} months`;

const retention: [string, string][] = [
  ['Licence orders never paid', `${Math.round(RETENTION_DAYS.unpaidSeatOrders / 30)} months`],
  ['Account, progress, labs, exams, certificates', 'As long as the account exists, then erasure on request'],
  ['Conversations with the assistant', `${years(RETENTION_DAYS.assistantConversations)} without a new message`],
  ['Diagnostic sessions (descriptions, pasted logs)', years(RETENTION_DAYS.diagnosticSessions)],
  ['Commands typed in labs', `${years(RETENTION_DAYS.labTranscripts)} after the lab ends`],
  ['Exam integrity signals (tab switches, pastes)', `${years(RETENTION_DAYS.examIntegrity)} after the exam`],
  ['Read notifications', years(RETENTION_DAYS.readNotifications)],
  ['Organisation invitations (accepted, cancelled or expired)', years(RETENTION_DAYS.organizationInvitations)],
  ['Record of notification emails sent', years(RETENTION_DAYS.notificationEmails)],
  ['Record of notifications sent to phones', years(RETENTION_DAYS.pushNotifications)],
  ['Phone registered for notifications', `${years(RETENTION_DAYS.pushDevices)} without contact from the app, or until you turn them off`],
  ['Audit log (publications, revocations, administration actions)', years(RETENTION_DAYS.auditLog)],
  [
    'Invoices, exam purchases, licence orders, affiliate commissions and payouts, marketplace sales and payouts (accounting records)',
    `${years(RETENTION_DAYS.billingRecords)}, even after the account is deleted`,
  ],
];

export function PrivacyPolicyEn({ editor, contact }: { editor: string; contact: string }) {
  return (
    <article className="prose-sm max-w-3xl space-y-6">
      <h1 className="text-3xl font-bold">Privacy and personal data</h1>
      <p className="text-muted-foreground">
        This page explains what data SysMaster processes, why, for how long, and how to exercise your rights (General Data
        Protection Regulation, GDPR). The French version of this policy is the reference version.
      </p>

      <Card>
        <CardTitle>Data controller</CardTitle>
        <p className="mt-2 text-sm">{editor}</p>
        <p className="mt-1 text-sm">Contact for any question about your data: {contact}</p>
      </Card>

      <Card>
        <CardTitle>Data processed and purposes</CardTitle>
        <ul className="mt-2 list-disc space-y-2 pl-5 text-sm">
          <li><strong>Account</strong> (email, display name, roles): to identify you and secure access. Legal basis: performance of the service.</li>
          <li><strong>Learning</strong> (paths, lessons, quizzes, placement tests, labs, exams, certificates): to track your progress and issue verifiable certificates. Legal basis: performance of the service.</li>
          <li><strong>Public skills passport</strong>, only if you turn it on: your name, your valid certificates and their skills become visible to anyone with the link. You can turn it off at any time from “My certifications”. Legal basis: consent.</li>
          <li><strong>Assistant and diagnostic</strong> (questions, descriptions, pasted logs): to answer you. Do not paste passwords or third-party data. Legal basis: performance of the service. If you say which lead solved a problem, that feedback is also used, as counts without your name or your description, to improve the diagnostic engine; it is optional, can be changed for 30 days, and follows the retention period of the diagnostic.</li>
          <li><strong>Community</strong> (topics, answers, group and mentoring messages, reports): to enable mutual help and moderate it. Legal basis: performance of the service and legitimate interest (moderation).</li>
          <li><strong>Payment</strong> (plan subscribed, invoices, exams purchased, promo codes used, amounts): to collect payments and keep the accounts. Legal basis: performance of the contract and legal obligation (keeping accounting records).</li>
          <li>
            <strong>Affiliation</strong>, if you join the programme: your code, your commission rate, the number of your referrals,
            your commissions and your payouts, to calculate and pay what you are owed. Your bank and identity details are entered
            at Stripe (Stripe Connect), never at SysMaster. If you accept an invitation, we keep the code of the affiliate who
            invited you; they never see your name, your address or your activity, only a number of referrals and their
            commissions. Legal basis: performance of the contract (affiliate programme) and legal obligation (accounting
            records). When the account is deleted, the programme is closed and commissions not yet paid out are cancelled.
          </li>
          <li>
            <strong>Marketplace</strong>: if you buy a course, a lab or an exercise pack, the order (content bought, amount, date,
            your request for immediate access, which waives the right of withdrawal) and your access; the seller never sees your
            name. If you sell, your courses, labs and exercises for sale, your sales (without the buyers’ identity), your
            earnings and your payouts; your identity and bank details are entered at Stripe (Stripe Connect). The law requires
            the platform to report each seller’s sales and identity to the tax authorities every year (European directive
            2021/514, known as DAC7) and to keep a record for ten years: the link with your Stripe account is kept for that
            purpose, even after your account is deleted. Legal basis: performance of the contract (purchase, terms of sale) and
            legal obligation (accounting, DAC7 reporting). When the account is deleted, your content is withdrawn from sale
            (buyers keep their access) and earnings not yet paid out are cancelled.
          </li>
          <li><strong>Security</strong> (audit log, exam integrity signals): to prevent fraud and abuse. Legal basis: legitimate interest.</li>
          <li>
            <strong>Organisations</strong> (company, school or training centre licence): when you accept an invitation or join
            your institution’s organisation with your work address, the organisation’s managers and trainers see your name,
            your email address (managers only) and your progress: level, XP, lessons, labs solved, paths and valid
            certifications. They never see your conversations with the assistant, your diagnostics or your private messages.
            You can leave the organisation at any time. Legal basis: performance of the contract with your organisation and its
            legitimate interest in following the training it pays for. If you buy a licence online, the order (organisation,
            number of seats, amount, dates) is kept for ten years as an accounting record; an order never paid is erased after
            90 days.
          </li>
        </ul>
        <p className="mt-3 text-sm">Your data is neither sold nor used to train an artificial intelligence model.</p>
      </Card>

      <Card>
        <CardTitle>Recipients and processors</CardTitle>
        <ul className="mt-2 list-disc space-y-2 pl-5 text-sm">
          <li>Authentication is handled by our own Keycloak server.</li>
          <li>
            Notification emails go through our email provider, which receives your address and the short text of the
            notification, nothing else. Every email contains a link to stop receiving that type of email.
          </li>
          <li>
            If you turn on notifications in the mobile app, they go through Expo’s notification service, then through Apple or
            Google depending on your phone. They receive a technical identifier of the app on your phone and the title of the
            notification (for example “New reply to your topic”), never your name, your address or the content of a message.
            These services may process this data outside the European Union, under standard contractual clauses.
          </li>
          <li>
            When the assistant uses an external AI model (Anthropic, Claude), the text of your question and the useful
            documentation extracts are sent to it, without your name or email. If you ask the diagnostic to have a screenshot
            read by the AI, the image is also sent, without its metadata; SysMaster does not keep it. Reading a screenshot
            without the AI happens in your browser and sends nothing. Anthropic may process this data outside the European
            Union, under standard contractual clauses.
          </li>
          <li>
            Payment goes through Stripe, which collects your payment details: SysMaster never sees your card number and only
            sends Stripe the internal identifier of your account. Stripe may process this data outside the European Union,
            under standard contractual clauses, and keeps its own accounting obligations.
          </li>
        </ul>
      </Card>

      <Card>
        <CardTitle>Retention periods</CardTitle>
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
        <p className="mt-3 text-sm text-muted-foreground">These periods are applied automatically, every hour.</p>
      </Card>

      <Card>
        <CardTitle>Your rights</CardTitle>
        <ul className="mt-2 list-disc space-y-2 pl-5 text-sm">
          <li>
            <strong>Access and portability</strong>: download all your data in one file from{' '}
            <Link href="/compte" className="link">My account</Link>.
          </li>
          <li>
            <strong>Erasure</strong>: request deletion from My account. It is carried out {ERASURE_GRACE_DAYS} days later, and
            you can cancel it until then. Your public topics and answers remain, signed “Deleted account”, so as not to break
            discussions; write to us beforehand if you want them removed too. An active subscription is cancelled on that day,
            an exam attempt paid for but not used is refunded, and invoices are kept for the period required by law.
          </li>
          <li><strong>Rectification</strong>: your name and email can be changed in the account’s security area.</li>
          <li><strong>Objection, restriction, questions</strong>: write to {contact}.</li>
          <li>
            <strong>Complaint</strong>: you can lodge a complaint with the CNIL, the French data protection authority (
            <a href="https://www.cnil.fr/en/complaints" className="link" rel="noopener noreferrer">cnil.fr/en/complaints</a>).
          </li>
        </ul>
      </Card>

      <Card>
        <CardTitle>Cookies</CardTitle>
        <p className="mt-2 text-sm">
          SysMaster only uses strictly necessary cookies: sign-in (session and protection against request forgery) and, if you
          change the interface language, that choice (one year). No audience measurement or advertising cookies: no consent is
          therefore requested.
        </p>
      </Card>

      <Card>
        <CardTitle>Mobile app</CardTitle>
        <p className="mt-2 text-sm">
          The Android and iOS app uses the same sign-in and the same account as the site. On the phone, it only keeps the token
          that keeps you signed in, in the system’s secure keychain, and the paths, lessons and command sheets you have viewed,
          to reread them offline (with the status of your lessons). Your profile and your dashboard are not copied to the
          device. Phone notifications are only turned on if you ask, in the Account tab, and are turned off in the same place
          or when you sign out. The diagnostic and the assistant work there as on the site: your descriptions, logs and
          questions are sent to the server and kept for the periods above, but never copied to the phone. Signing out erases
          both; you can also erase the content from the Account tab. The app contains no audience measurement or advertising
          tool.
        </p>
      </Card>

      <Card>
        <CardTitle>Desktop app</CardTitle>
        <p className="mt-2 text-sm">
          The app for Windows, macOS and Linux shows the site in a window, with the same account. It adds a single feature: in
          the diagnostic, “Read this machine’s state”, always at your request and after a system confirmation. It reads,
          without changing anything, failed services, recent log errors, disk space, memory and network. Your account name,
          the machine name, MAC addresses, emails and detected secrets are masked, then the result is shown in the page:
          nothing is sent until you have reread it, chosen it part by part, then analysed it. What you send is treated like a
          pasted log, with the same retention period. The app keeps nothing on the computer apart from your session, and
          contains no audience measurement tool.
        </p>
      </Card>
    </article>
  );
}
