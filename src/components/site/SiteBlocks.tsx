import Link from "next/link";

// Building blocks shared by the public website pages.
// Colours: navy (--navy, also --brand), red (--red) for the main buttons,
// mustard (--mustard) for highlights. Set in app/(site)/layout.tsx.

export const tint = "bg-[color-mix(in_srgb,var(--mustard)_10%,white)]";

// A short mustard bar under headings, with a red tip
export const Underline = ({ light = false }: { light?: boolean }) => (
  <span aria-hidden className="mt-3 flex gap-1">
    <span className="h-1.5 w-12 rounded-full bg-[var(--mustard)]" />
    <span className={`h-1.5 w-3 rounded-full ${light ? "bg-white/70" : "bg-[var(--red)]"}`} />
  </span>
);

export const PageHero = ({
  eyebrow,
  title,
  intro,
  children,
}: {
  eyebrow?: string;
  title: string;
  intro?: string;
  children?: React.ReactNode;
}) => (
  <section className="relative overflow-hidden bg-[var(--navy)] text-white">
    <HeroShapes />
    <div className="relative mx-auto max-w-6xl px-4 py-14 md:py-20">
      {eyebrow && (
        <p className="text-sm font-semibold uppercase tracking-widest text-[var(--mustard)]">{eyebrow}</p>
      )}
      <h1 className="mt-2 max-w-3xl text-3xl md:text-5xl font-bold tracking-tight">{title}</h1>
      <Underline light />
      {intro && <p className="mt-4 max-w-2xl text-lg text-white/80">{intro}</p>}
      {children}
    </div>
  </section>
);

// Crisp shapes in the school colours behind the navy heroes
export const HeroShapes = () => (
  <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
    <div className="absolute -right-24 -top-32 hidden h-80 w-80 rounded-full border-[10px] border-[var(--mustard)] md:block" />
    <div className="absolute -right-10 -top-16 hidden h-48 w-48 rounded-full border-[3px] border-white/40 md:block" />
    <div className="absolute right-12 top-44 hidden h-6 w-6 rounded-full bg-[var(--red)] md:block" />
    <div className="absolute -bottom-20 -left-20 h-44 w-44 rounded-full border-[8px] border-[var(--red)] opacity-80" />
    <div className="absolute inset-0 opacity-[0.07] [background-image:radial-gradient(white_1px,transparent_1px)] [background-size:22px_22px]" />
  </div>
);

export const Section = ({
  title,
  intro,
  children,
  muted,
}: {
  title?: string;
  intro?: string;
  children: React.ReactNode;
  muted?: boolean;
}) => (
  <section className={muted ? "bg-[#F6F7FB]" : ""}>
    <div className="mx-auto max-w-6xl px-4 py-14">
      {title && (
        <>
          <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-[var(--navy)]">{title}</h2>
          <Underline />
        </>
      )}
      {intro && <p className="mt-3 max-w-2xl text-gray-600">{intro}</p>}
      <div className={title || intro ? "mt-8" : ""}>{children}</div>
    </div>
  </section>
);

export const FeatureCard = ({ title, body, icon }: { title: string; body: string; icon?: string }) => (
  <div className="group rounded-2xl border border-gray-100 border-t-4 border-t-[var(--navy)] bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-t-[var(--red)] hover:shadow-md">
    {icon && (
      <span aria-hidden className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--mustard)_22%,white)] text-lg">
        {icon}
      </span>
    )}
    <h3 className="font-semibold text-[var(--navy)]">{title}</h3>
    <p className="mt-1.5 text-sm text-gray-600 leading-relaxed">{body}</p>
  </div>
);

export const PrimaryLink = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Link href={href} className="inline-flex items-center rounded-full bg-[var(--red)] px-6 py-3 text-sm font-semibold text-white shadow-md shadow-red-900/20 transition hover:brightness-110">
    {children}
  </Link>
);

export const SecondaryLink = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Link href={href} className="inline-flex items-center rounded-full border-2 border-[var(--mustard)] px-6 py-3 text-sm font-semibold text-[var(--mustard)] transition hover:bg-[var(--mustard)] hover:text-[var(--navy)]">
    {children}
  </Link>
);

export const CtaBand = ({ title, body }: { title: string; body: string }) => (
  <section className="relative overflow-hidden bg-[var(--navy)]">
    <HeroShapes />
    <div className="relative mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 py-14 md:flex-row md:items-center md:justify-between">
      <div className="text-white">
        <h2 className="text-2xl md:text-3xl font-bold">{title}</h2>
        <p className="mt-1 text-white/80">{body}</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Link href="/register" className="rounded-full bg-[var(--red)] px-6 py-3 text-sm font-semibold text-white shadow-md hover:brightness-110">
          Register now
        </Link>
        <Link href="/contact" className="rounded-full border-2 border-[var(--mustard)] px-6 py-3 text-sm font-semibold text-[var(--mustard)] hover:bg-[var(--mustard)] hover:text-[var(--navy)]">
          Ask a question
        </Link>
      </div>
    </div>
  </section>
);

export const LESSON_TYPES = [
  {
    icon: "👤",
    title: "One-on-one",
    body: "A teacher's full attention, at your pace, focused on exactly what you find hard.",
  },
  {
    icon: "👥",
    title: "Group classes",
    body: "Small groups that learn together, ask questions and practise exam work side by side.",
  },
  {
    icon: "🏠",
    title: "House calls",
    body: "A teacher comes to your home, so lessons fit around family and travel time.",
  },
  {
    icon: "💻",
    title: "Online",
    body: "Live lessons on Zoom or Microsoft Teams, joined with one click from your dashboard.",
  },
];
