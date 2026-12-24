import Link from "next/link";
import type { Metadata } from "next";
import { PageHero, Section } from "@/components/site/SiteBlocks";
import { formatRand } from "@/lib/money";
import { getSettings } from "@/lib/schoolSettings";

export const generateMetadata = async (): Promise<Metadata> => {
  const s = await getSettings();
  return { title: `Terms and conditions · ${s.schoolName}` };
};

// The terms learners and parents agree to when they register and subscribe.
// Prices and the subscription length come from the school's settings, so
// they stay right when an admin changes them. Update UPDATED when the
// wording changes.
const UPDATED = "24 December 2026";

const TermsPage = async () => {
  const s = await getSettings();
  const name = s.schoolName;
  const contact = [s.contactEmail, s.contactPhone].filter(Boolean).join(" or ");
  const link = "text-[var(--brand)] underline";
  const H = ({ children }: { children: React.ReactNode }) => <h2 className="mt-8 text-xl font-semibold text-gray-900">{children}</h2>;

  return (
    <>
      <PageHero eyebrow="Legal" title="Terms and conditions" intro={`The rules for using ${name}'s website, app and subscriptions. Last updated ${UPDATED}.`} />
      <Section>
        <div className="mx-auto max-w-3xl text-gray-700 leading-relaxed [&_li]:mt-1 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-6 [&_p]:mt-2">
          <H>About these terms</H>
          <p>
            {name} (“we”) runs this website and app. By registering or paying for a subscription, you agree to these terms.
            If the learner is under 18, a parent or guardian must agree to them on the learner&apos;s behalf. Nothing here
            takes away your rights under the Consumer Protection Act or the Electronic Communications and Transactions Act.
          </p>

          <H>Accounts</H>
          <ul>
            <li>Give correct details when you register, and keep them up to date.</li>
            <li>Each account is for one person. Keep your password to yourself; you&apos;re responsible for what happens on your account.</li>
            <li>Parents can link their children to their own account to follow their progress and pay for them.</li>
          </ul>

          <H>Subscriptions</H>
          <ul>
            <li>
              A subscription unlocks lesson videos, study material and tests for the subjects you choose:{" "}
              <b>{formatRand(s.subscription3Price)} for 3 subjects</b> or <b>{formatRand(s.subscription6Price)} for 6 subjects</b>,
              for <b>{s.subscriptionDays} days</b>.
            </li>
            <li>You choose the subjects when you pay. They stay the same for that period; you can add more subjects with another subscription.</li>
            <li>When a subscription ends, those subjects lock again until you renew. Your marks and progress are kept.</li>
            <li>Learners who paid the registration fee keep their own subjects open without a subscription.</li>
            <li>If we change our prices, the new price only applies from your next payment, and we show it in the app before you pay.</li>
          </ul>

          <H>Payments</H>
          <ul>
            <li>Payments are in South African rand and are processed by Paystack (card, Instant EFT and the other ways Paystack offers).</li>
            <li>We never see or store your full card number; we only keep the card type and last four digits.</li>
            <li>Paystack emails you a receipt for every payment.</li>
          </ul>

          <H>Automatic renewal</H>
          <ul>
            <li>
              If you pay by card, your subscription renews automatically: about a day before it ends, we charge the same card
              the current price for the same number of subjects, and you get a message when it&apos;s done.
            </li>
            <li>
              You can switch automatic renewal off at any time under <b>Subscribe</b> in the app. Your subscription then
              stays open until its end date and isn&apos;t charged again.
            </li>
            <li>If the card is declined, we tell you, and the subscription ends on its end date unless you pay again.</li>
            <li>Without automatic renewal, we remind you 3 days before your subscription ends.</li>
          </ul>

          <H>Refunds</H>
          <p>
            See our <Link href="/refunds" className={link}>refund policy</Link>.
          </p>

          <H>Promo codes and invites</H>
          <p>
            Promo codes and free days for inviting friends can only be used as described when they&apos;re given. They have no
            cash value and can&apos;t be exchanged for money. We may stop codes that are misused.
          </p>

          <H>Using our lessons and materials</H>
          <ul>
            <li>Lessons, videos, past papers, tests and study material are for your own studying.</li>
            <li>Don&apos;t share your account, or copy, sell or re-upload our material without our written permission.</li>
            <li>NOVA, the study tutor, is an AI helper. It can make mistakes, so check important answers with your teacher.</li>
          </ul>

          <H>Behaving well</H>
          <p>
            Be respectful in online classes, reviews and messages. Don&apos;t cheat on tests, try to break into other accounts,
            or misuse the app. We may suspend or close accounts that break these terms, and we&apos;ll tell you why.
          </p>

          <H>Our responsibility</H>
          <p>
            We work hard to keep lessons accurate and the app available, but we can&apos;t promise particular results or that the
            app will never be down. If something we&apos;re responsible for stops you using a subscription you paid for, contact us
            and we&apos;ll put it right, for example by adding days or refunding you.
          </p>

          <H>Privacy</H>
          <p>
            How we look after personal information is in our <Link href="/privacy" className={link}>privacy notice</Link>.
          </p>

          <H>Changes and contact</H>
          <p>
            We may update these terms; the date at the top shows the latest version, and important changes are announced in
            the app. These terms are governed by South African law.{" "}
            {contact ? <>Questions? Contact us at {contact}.</> : <>Questions? Use the <Link href="/contact" className={link}>contact page</Link>.</>}
          </p>
        </div>
      </Section>
    </>
  );
};

export default TermsPage;
