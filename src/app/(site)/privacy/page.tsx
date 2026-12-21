import Link from "next/link";
import type { Metadata } from "next";
import { PageHero, Section } from "@/components/site/SiteBlocks";
import { getSettings } from "@/lib/schoolSettings";

export const generateMetadata = async (): Promise<Metadata> => {
  const s = await getSettings();
  return { title: `Privacy notice · ${s.schoolName}` };
};

// The school's privacy notice under the Protection of Personal Information
// Act (POPIA). Keep it in plain words; update UPDATED when it changes.
const UPDATED = "21 December 2026";

const PrivacyPage = async () => {
  const s = await getSettings();
  const name = s.schoolName;
  const contact = [s.contactEmail, s.contactPhone].filter(Boolean).join(" or ");
  const H = ({ children }: { children: React.ReactNode }) => <h2 className="mt-8 text-xl font-semibold text-gray-900">{children}</h2>;

  return (
    <>
      <PageHero eyebrow="POPIA" title="Privacy notice" intro={`How ${name} looks after the personal information of learners, parents and staff. Last updated ${UPDATED}.`} />
      <Section>
        <div className="mx-auto max-w-3xl text-gray-700 leading-relaxed [&_li]:mt-1 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-6 [&_p]:mt-2">
          <H>Who we are</H>
          <p>
            {name} (“we”) runs this website and app. We are the responsible party for the personal information in it, under the
            Protection of Personal Information Act 4 of 2013 (POPIA). {contact ? <>You can reach our Information Officer at {contact}.</> : <>You can reach our Information Officer through the <Link href="/contact" className="text-[var(--brand)] underline">contact page</Link>.</>}
          </p>

          <H>What we collect</H>
          <ul>
            <li><b>Learners:</b> name, date of birth, grade, school, subjects, contact details, and the guardian details given at registration.</li>
            <li><b>Learning records:</b> attendance, results, test and practice answers, progress, certificates, and questions asked to NOVA (the study tutor).</li>
            <li><b>Parents and guardians:</b> name, contact details and the children linked to the account.</li>
            <li><b>Payments:</b> invoices, payments and subscriptions. Card details are handled by Paystack; we only keep the card type and last four digits.</li>
            <li><b>Technical:</b> sign-in records and notification settings needed to keep accounts secure and working.</li>
          </ul>

          <H>Why we use it</H>
          <ul>
            <li>To register learners, teach them, mark their work and report progress to them and their parents.</li>
            <li>To run classes, online lessons, tests, certificates and the study tutor.</li>
            <li>To bill fees and subscriptions, and remind people about payments.</li>
            <li>To send the messages people choose in their notification settings (WhatsApp, app notifications or email).</li>
            <li>To keep the app secure, fix problems, and meet our legal duties.</li>
          </ul>
          <p>We don&apos;t sell personal information, and we don&apos;t use it for advertising.</p>

          <H>Children</H>
          <p>
            Most of our learners are under 18, so we process their information with the consent of a parent or guardian, given
            at registration. Parents can see their child&apos;s learning records in their own account. On the weekly leaderboard,
            learners show as first name and surname initial only, and they can hide their name.
          </p>

          <H>Who helps us (operators)</H>
          <p>We use trusted service providers who process information for us under agreements to keep it secure:</p>
          <ul>
            <li>Vercel (hosting and file storage) and Turso (database).</li>
            <li>Paystack (payments).</li>
            <li>Meta WhatsApp Business (WhatsApp messages), and our email provider.</li>
            <li>Anthropic (Claude), which writes tests and practice questions and powers NOVA. What learners type to NOVA is sent to Anthropic to get an answer.</li>
            <li>Zoom or Microsoft Teams (online lessons) and YouTube (lesson videos).</li>
          </ul>
          <p>
            Some of these providers store information outside South Africa. We only use providers that protect it to a
            standard comparable to POPIA.
          </p>

          <H>How long we keep it</H>
          <p>
            We keep learner and payment records for as long as the learner is with us and afterwards for as long as the law
            requires (for example, financial records for tax purposes). Backups are kept for 30 days. After that, we delete or
            anonymise information we no longer need.
          </p>

          <H>Keeping it safe</H>
          <p>
            Accounts are password protected (with optional two-factor sign-in), traffic is encrypted, each person only sees what
            their role allows, and we keep private daily backups. If we learn of a breach that affects you, we will tell you and
            the Information Regulator as POPIA requires.
          </p>

          <H>Your rights</H>
          <ul>
            <li><b>See your information:</b> signed-in learners and parents can download it under Settings → Your information.</li>
            <li><b>Correct it:</b> update your profile, or ask us to fix anything that&apos;s wrong.</li>
            <li><b>Delete it:</b> ask under Settings → Your information. We&apos;ll delete what we&apos;re not required by law to keep.</li>
            <li><b>Object or withdraw consent:</b> for example, switch off WhatsApp messages in Settings, or contact us.</li>
            <li>
              <b>Complain:</b> talk to us first; if you&apos;re not happy, you can complain to the Information Regulator at{" "}
              <a href="https://inforegulator.org.za/complaints/" className="text-[var(--brand)] underline" target="_blank" rel="noopener noreferrer">inforegulator.org.za</a>.
            </li>
          </ul>
        </div>
      </Section>
    </>
  );
};

export default PrivacyPage;
