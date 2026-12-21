import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import AutoRefresh from "@/components/AutoRefresh";
import Menu from "@/components/Menu";
import Navbar from "@/components/Navbar";
import Sidebar from "@/components/Sidebar";
import InstallPrompt from "@/components/app/InstallPrompt";
import { getSettings, siteContent } from "@/lib/schoolSettings";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { role } = await auth();
  // The cookie looked valid to the proxy, but the account is gone or the
  // session was revoked by a password change
  if (!role) redirect("/sign-in");
  const homeHref = role ? `/${role}` : "/";
  const settings = await getSettings();
  const { schoolName } = settings;

  return (
    <div className="h-screen flex">
      <Sidebar>
        <Link
          href={homeHref}
          className="flex items-center justify-center lg:justify-start gap-2 lg:px-3 group-data-[open=true]/side:justify-start group-data-[open=true]/side:px-3"
        >
          <Image src={siteContent(settings).logoUrl} alt="logo" width={32} height={32} unoptimized className="h-8 w-8 object-contain" />
          <span className="hidden lg:block group-data-[open=true]/side:block font-semibold text-gray-800">
            {schoolName}
          </span>
        </Link>
        <Menu />
      </Sidebar>

      <div className="w-[86%] md:w-[92%] lg:w-[84%] xl:w-[86%] bg-[#F7F8FA] overflow-y-auto flex flex-col">
        <AutoRefresh />
        <Navbar />
        {(role === "student" || role === "parent") && <InstallPrompt />}
        {children}
      </div>
    </div>
  );
}
