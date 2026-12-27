import {
  CtaBand,
  FeatureCard,
  LESSON_TYPES,
  PrimaryLink,
  HeroShapes,
  SecondaryLink,
  Section,
  Underline,
} from "@/components/site/SiteBlocks";
import Stars from "@/components/reviews/Stars";
import { formatRand } from "@/lib/money";
import prisma from "@/lib/prisma";
import { planPrice } from "@/lib/subscriptions";
import { publicTestimonials } from "@/lib/testimonials";
import { getSettings, siteContent } from "@/lib/schoolSettings";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

export const generateMetadata = async (): Promise<Metadata> => {
  const s = await getSettings();
  return { title: s.schoolName, description: siteContent(s).tagline };
};

const STEPS = [
  { title: "Register online", body: "Fill in your details, choose your subjects and how you want each one taught, and sign the enrolment agreement." },
  { title: "Get your student number", body: "You receive it straight away. Give it to your parent or guardian so they can create their own account." },
  { title: "We place you in a class", body: "The school reviews your registration and places you in a class for your grade, then your account is activated." },
  { title: "Start learning", body: "See your timetable, join online lessons, download study material and question papers, and track your results." },
];

const PARENT_FEATURES = [
  { icon: "📅", title: "Timetable and online classes", body: "See every lesson, and join Zoom or Teams classes from the dashboard." },
  { icon: "📈", title: "Results and attendance", body: "Follow marks, assignments and attendance for each child as the term goes on." },
  { icon: "📚", title: "Study material", body: "Notes, past question papers and memorandums for the subjects you're registered for." },
  { icon: "🧾", title: "Fees and statements", body: "See what's due, and download invoices and statements as PDF whenever you need them." },
];

const FAQ = [
  { q: "Which grades do you teach?", a: "Learners choose the grade they're enrolling into when they register. Contact us if you're not sure which class fits." },
  { q: "Can I mix online and in-person lessons?", a: "Yes. You choose a lesson type per subject, so Mathematics could be one-on-one while Physical Sciences is online." },
  { q: "How do parents get access?", a: "After a learner registers they receive a student number. The parent registers with that number and the learner's date of birth." },
  { q: "What do I need for online lessons?", a: "A phone, tablet or computer with a reliable internet connection. Lessons run on Zoom or Microsoft Teams and are joined from the dashboard." },
];

const HomePage = async () => {
  const [settings, reviews, paperCount] = await Promise.all([
    getSettings(),
    publicTestimonials(6),
    prisma.pastPaper.count(),
  ]);
  const content = siteContent(settings);

  return (
    <>
      {/* HERO */}
      <section className="relative overflow-hidden bg-[var(--navy)] text-white">
        <HeroShapes />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 md:py-24 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-[var(--mustard)]">
              <span className="h-2 w-2 rounded-full bg-[var(--red)]" /> Mathematics &amp; science tutoring
            </p>
            <h1 className="mt-4 text-4xl md:text-6xl font-bold tracking-tight">{settings.schoolName}</h1>
            <Underline light />
            <p className="mt-5 max-w-xl text-lg text-white/80">{content.tagline}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <PrimaryLink href="/register">Register now</PrimaryLink>
              <SecondaryLink href="/subjects">See our subjects</SecondaryLink>
            </div>
            {settings.whatsapp && (
              <a
                href={`https://wa.me/${settings.whatsapp}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 inline-block text-sm font-medium text-white/75 hover:text-[var(--mustard)]"
              >
                Questions? Chat to us on WhatsApp →
              </a>
            )}
          </div>
          <div className="relative mx-auto w-full max-w-md pr-3 lg:max-w-none lg:pr-0">
            <div aria-hidden className="absolute inset-0 right-3 translate-x-3 translate-y-3 rounded-[2rem] bg-[var(--mustard)] lg:-inset-3 lg:right-0" />
            <Image
              src="/home-hero.jpg"
              alt={`Your teacher at ${settings.schoolName}, smiling and welcoming you`}
              width={1100}
              height={1375}
              priority
              sizes="(min-width: 1024px) 480px, 90vw"
              className="relative rounded-[2rem] shadow-2xl ring-4 ring-white/90"
            />
            <div className="absolute -bottom-5 left-4 flex flex-wrap gap-2">
              {LESSON_TYPES.map((t) => (
                <span key={t.title} className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[var(--navy)] shadow-md">
                  <span aria-hidden>{t.icon}</span> {t.title}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      <Section title="Learn the way that works for you" intro="Choose how each subject is taught. You can change it later with the school.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {LESSON_TYPES.map((t) => (
            <FeatureCard key={t.title} {...t} />
          ))}
        </div>
      </Section>

      <Section title="Lessons on your phone" intro="Tap a subject to see its tutorial videos, study material and tests.">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-gray-100 border-t-4 border-t-[var(--navy)] bg-white p-6 shadow-sm">
            <p className="text-3xl font-bold text-[var(--navy)]">{formatRand(planPrice(settings, 3))}</p>
            <p className="font-semibold text-gray-900">3 subjects</p>
            <p className="mt-1 text-sm text-gray-600">Videos, study material and tests for {settings.subscriptionDays} days.</p>
            <Link href="/list/subscribe" className="mt-5 inline-block rounded-full bg-[var(--red)] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:brightness-110">
              Subscribe
            </Link>
          </div>
          <div className="relative rounded-2xl border-2 border-[var(--mustard)] bg-white p-6 shadow-md">
            <span className="absolute -top-3 right-5 rounded-full bg-[var(--red)] px-3 py-0.5 text-xs font-bold uppercase tracking-wide text-white">Best value</span>
            <p className="text-3xl font-bold text-[var(--navy)]">{formatRand(planPrice(settings, 6))}</p>
            <p className="font-semibold text-gray-900">6 subjects</p>
            <p className="mt-1 text-sm text-gray-600">Best value: double the subjects for {settings.subscriptionDays} days.</p>
            <Link href="/list/subscribe" className="mt-5 inline-block rounded-full bg-[var(--red)] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:brightness-110">
              Subscribe
            </Link>
          </div>
          <Link href="/past-papers" className="flex flex-col justify-between rounded-2xl bg-[var(--navy)] p-6 text-white shadow-sm hover:shadow-md">
            <div>
              <p className="text-3xl" aria-hidden>📝</p>
              <p className="mt-2 font-semibold text-[var(--mustard)]">Free past papers</p>
              <p className="mt-1 text-sm text-white/80">
                {paperCount > 0 ? `${paperCount} collections` : "Collections"} of national and provincial papers and memos. No sign-in needed.
              </p>
            </div>
            <span className="mt-4 text-sm font-semibold text-white">Browse past papers →</span>
          </Link>
        </div>
        <p className="mt-4 text-sm text-gray-500">
          Pay with Paystack (card or Instant EFT). New learner?{" "}
          <Link href="/register" className="font-semibold text-[var(--brand)] hover:underline">Register first</Link>, then subscribe.
        </p>
      </Section>

      {reviews.count > 0 && (
        <Section muted title="What learners and parents say">
          <div id="reviews" className="-mt-4 mb-6 flex items-center gap-3">
            <Stars value={reviews.average} size="text-2xl" />
            <span className="text-lg font-semibold text-gray-900">{reviews.average.toFixed(1)} out of 5</span>
            <span className="text-sm text-gray-500">from {reviews.count} review{reviews.count === 1 ? "" : "s"}</span>
          </div>
          <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {reviews.list.map((r) => (
              <li key={r.id} className="flex flex-col rounded-2xl bg-white p-6 shadow-sm ring-1 ring-gray-100">
                <Stars value={r.rating} />
                <blockquote className="mt-3 flex-1 text-sm text-gray-700">&ldquo;{r.text}&rdquo;</blockquote>
                <p className="mt-4 text-sm font-semibold text-gray-900">{r.displayName}</p>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="How it works">
        <ol className="grid gap-4 md:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
              <span className={`inline-flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold ${["bg-[var(--navy)] text-white", "bg-[var(--red)] text-white", "bg-[var(--mustard)] text-[var(--navy)]", "bg-[var(--navy)] text-white"][i]}`}>
                {i + 1}
              </span>
              <h3 className="mt-3 font-semibold text-gray-900">{s.title}</h3>
              <p className="mt-1.5 text-sm text-gray-600">{s.body}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section muted title="Everything in one place for learners and parents" intro="Every learner and parent gets their own secure account.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PARENT_FEATURES.map((f) => (
            <FeatureCard key={f.title} {...f} />
          ))}
        </div>
      </Section>

      <Section title="Questions parents ask">
        <div className="grid gap-3 md:grid-cols-2">
          {FAQ.map((f) => (
            <details key={f.q} className="group rounded-2xl border border-gray-100 border-l-4 border-l-[var(--mustard)] p-5 open:shadow-sm">
              <summary className="cursor-pointer list-none font-semibold text-[var(--navy)] flex justify-between gap-4">
                {f.q}
                <span aria-hidden className="text-xl leading-none text-[var(--red)] group-open:rotate-45 transition">+</span>
              </summary>
              <p className="mt-2 text-sm text-gray-600">{f.a}</p>
            </details>
          ))}
        </div>
      </Section>

      <CtaBand title="Ready to start?" body="Registration takes about ten minutes. Have your subjects and your parent's details ready." />
    </>
  );
};

export default HomePage;
