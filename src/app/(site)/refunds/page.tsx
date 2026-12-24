import Link from "next/link";
import type { Metadata } from "next";
import { PageHero, Section } from "@/components/site/SiteBlocks";
import { getSettings } from "@/lib/schoolSettings";

export const generateMetadata = async (): Promise<Metadata> => {
  const s = await getSettings();
  return { title: `Refund policy · ${s.schoolName}` };
};

// When subscriptions are refunded. REFUND_DAYS matches the 7-day cooling-off
// period in the Electronic Communications and Transactions Act; update
// UPDATED when the wording changes.
const UPDATED = "24 December 2026";
const REFUND_DAYS = 7;

const RefundsPage = async () => {
  const s = await getSettings();
  const name = s.schoolName;
  const link = "text-[var(--brand)] underline";
  const H = ({ children }: { children: React.ReactNode }) => <h2 className="mt-8 text-xl font-semibold text-gray-900">{children}</h2>;
  const ask = s.contactEmail ? (
    <>email <a href={`mailto:${s.contactEmail}`} className={link}>{s.contactEmail}</a></>
  ) : (
    <>use the <Link href="/contact" className={link}>contact page</Link></>
  );

  return (
    <>
      <PageHero eyebrow="Legal" title="Refund policy" intro={`When and how ${name} refunds subscription payments. Last updated ${UPDATED}.`} />
      <Section>
        <div className="mx-auto max-w-3xl text-gray-700 leading-relaxed [&_li]:mt-1 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:mt-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mt-2">
          <H>{REFUND_DAYS}-day refund</H>
          <p>
            Changed your mind? Ask within <b>{REFUND_DAYS} days</b> of a payment and we&apos;ll refund it in full, no reasons
            needed. This applies to a first subscription and to an automatic renewal. Once refunded, the subjects that payment
            unlocked lock again.
          </p>

          <H>After {REFUND_DAYS} days</H>
          <p>
            Subscriptions aren&apos;t refunded after {REFUND_DAYS} days, but you can switch off automatic renewal under{" "}
            <b>Subscribe</b> in the app at any time. Your subscription then stays open until its end date and you won&apos;t be
            charged again.
          </p>

          <H>When we always refund</H>
          <ul>
            <li>You were charged twice for the same subscription.</li>
            <li>You were charged after switching automatic renewal off.</li>
            <li>A problem on our side stopped you using what you paid for. We may offer extra days instead, if you prefer.</li>
          </ul>

          <H>What isn&apos;t refunded</H>
          <ul>
            <li>Free days from promo codes or inviting friends (they have no cash value).</li>
            <li>The registration fee, which is covered by the school&apos;s registration terms.</li>
          </ul>

          <H>How to ask for a refund</H>
          <ol>
            <li>To ask, {ask}.</li>
            <li>Tell us the learner&apos;s name, the payment date and amount, and the email on the Paystack receipt.</li>
            <li>We reply within 3 working days.</li>
            <li>
              Approved refunds go back to the card or account you paid with, through Paystack. Banks usually show them within
              5–10 working days.
            </li>
          </ol>

          <p className="mt-8">
            See also our <Link href="/terms" className={link}>terms and conditions</Link> and{" "}
            <Link href="/privacy" className={link}>privacy notice</Link>.
          </p>
        </div>
      </Section>
    </>
  );
};

export default RefundsPage;
