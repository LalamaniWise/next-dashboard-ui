import { auth } from "@/lib/auth";
import { getSettings, siteContent } from "@/lib/schoolSettings";
import Image from "next/image";
import Link from "next/link";
import { cookies } from "next/headers";
import ThemeToggle from "@/components/site/ThemeToggle";
import "./site-theme.css";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/subjects", label: "Subjects" },
  { href: "/past-papers", label: "Past papers" },
  { href: "/online-classes", label: "Online classes" },
  { href: "/gallery", label: "Gallery" },
  { href: "/contact", label: "Contact" },
];

// The public website: header, footer and the school's accent colour
const SiteLayout = async ({ children }: { children: React.ReactNode }) => {
  const [settings, { role }, jar] = await Promise.all([getSettings(), auth(), cookies()]);
  const saved = jar.get("site_theme")?.value;
  const theme = saved === "dark" || saved === "light" ? saved : "system";
  const { logoUrl } = siteContent(settings);
  // The school's colours: navy, red and mustard
  const palette = { "--navy": "#0E2148", "--red": "#D62839", "--mustard": "#E3A817" } as React.CSSProperties;

  const accountLinks = role ? (
    <Link href={`/${role}`} className="whitespace-nowrap rounded-full bg-[var(--red)] px-4 py-2 text-sm font-semibold text-white hover:brightness-110">
      My dashboard
    </Link>
  ) : (
    <>
      <Link href="/sign-in" className="whitespace-nowrap px-3 py-2 text-sm font-semibold text-[var(--navy)] hover:text-[var(--red)]">
        Sign in
      </Link>
      <Link href="/register" className="rounded-full bg-[var(--red)] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:brightness-110">
        Register
      </Link>
    </>
  );

  return (
    <div style={palette} data-site-theme={theme} className="site-page min-h-screen flex flex-col bg-white text-gray-800 [--brand:#0E2148]">
      <header className="sticky top-0 z-40 border-b border-gray-100 bg-white/95 backdrop-blur">
        <div aria-hidden className="flex h-1">
          <span className="flex-[3] bg-[var(--navy)]" /><span className="flex-1 bg-[var(--red)]" /><span className="flex-1 bg-[var(--mustard)]" />
        </div>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/" className="flex items-center gap-2 min-w-0">
            <Image src={logoUrl} alt="" width={56} height={56} unoptimized className="h-12 w-12 sm:h-14 sm:w-14 rounded-md bg-white object-contain p-0.5" />
            <span className="max-w-[12rem] font-bold leading-tight text-[var(--navy)] lg:max-w-[13rem] lg:text-sm">{settings.schoolName}</span>
          </Link>
          <nav aria-label="Main" className="hidden lg:flex items-center gap-1">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="whitespace-nowrap rounded-full px-2.5 py-2 text-sm font-medium text-gray-600 hover:bg-[color-mix(in_srgb,var(--mustard)_15%,white)] hover:text-[var(--navy)]">
                {n.label}
              </Link>
            ))}
            <Link href="/for-schools" className="hidden xl:inline whitespace-nowrap rounded-full px-2.5 py-2 text-sm font-medium text-gray-600 hover:bg-[color-mix(in_srgb,var(--mustard)_15%,white)] hover:text-[var(--navy)]">
              For schools
            </Link>
          </nav>
          <div className="hidden lg:flex items-center gap-2">
            <ThemeToggle initial={theme} />
            {accountLinks}
          </div>
          {/* Small screens: a menu that works without JavaScript */}
          <div className="flex items-center gap-2 lg:hidden">
          <ThemeToggle initial={theme} />
          <details className="relative">
            <summary className="list-none cursor-pointer rounded-full bg-[var(--navy)] px-4 py-1.5 text-sm font-semibold text-white">
              Menu
            </summary>
            <div className="absolute right-0 mt-2 w-60 rounded-xl border border-gray-100 bg-white p-2 shadow-lg flex flex-col">
              {[...NAV, { href: "/for-schools", label: "For schools" }].map((n) => (
                <Link key={n.href} href={n.href} className="rounded-lg px-3 py-2 text-sm hover:bg-gray-50">
                  {n.label}
                </Link>
              ))}
              <div className="mt-2 flex flex-wrap gap-2 border-t border-gray-100 pt-2">{accountLinks}</div>
            </div>
          </details>
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="bg-[var(--navy)] text-white/75">
        <div aria-hidden className="flex h-1.5"><span className="flex-1 bg-[var(--red)]" /><span className="flex-1 bg-[var(--mustard)]" /></div>
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4 text-sm">
          <div className="flex flex-col gap-2">
            <Image src={logoUrl} alt="" width={96} height={96} unoptimized className="h-24 w-24 rounded-xl bg-white p-1.5 object-contain shadow-sm" />
            <span className="font-semibold text-white">{settings.schoolName}</span>
            <p className="text-white/60">{siteContent(settings).tagline}</p>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="font-semibold text-[var(--mustard)]">Visit</span>
            {NAV.slice(1).map((n) => (
              <Link key={n.href} href={n.href} className="text-white/75 hover:text-white">{n.label}</Link>
            ))}
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="font-semibold text-[var(--mustard)]">Get started</span>
            <Link href="/register/student" className="text-white/75 hover:text-white">Register as a learner</Link>
            <Link href="/register/parent" className="text-white/75 hover:text-white">Register as a parent</Link>
            <Link href="/sign-in" className="text-white/75 hover:text-white">Sign in</Link>
          </div>
          <div className="flex flex-col gap-1.5 text-white/75">
            <span className="font-semibold text-[var(--mustard)]">Contact</span>
            {settings.contactPhone && <a href={`tel:${settings.contactPhone.replace(/\s/g, "")}`}>{settings.contactPhone}</a>}
            {settings.contactEmail && <a href={`mailto:${settings.contactEmail}`}>{settings.contactEmail}</a>}
            {settings.address && <span className="whitespace-pre-line">{settings.address}</span>}
            {!settings.contactPhone && !settings.contactEmail && !settings.address && (
              <Link href="/contact" className="hover:text-white">Send us a message</Link>
            )}
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-white/50">
            <span>
              © {new Date().getFullYear()} {settings.schoolName} ·{" "}
              <Link href="/privacy" className="hover:text-white">Privacy notice</Link> ·{" "}
              <Link href="/terms" className="hover:text-white">Terms</Link> ·{" "}
              <Link href="/refunds" className="hover:text-white">Refunds</Link>
            </span>
            <Link href="/for-schools" className="hover:text-white">
              Run your school on this system →
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default SiteLayout;
