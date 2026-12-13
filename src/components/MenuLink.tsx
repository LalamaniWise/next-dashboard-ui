"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

const MenuLink = ({
  href,
  icon,
  label,
  badge,
  disabled,
}: {
  href: string;
  icon: string;
  label: string;
  // How many things are waiting there, e.g. registrations to approve
  badge?: number;
  disabled?: boolean;
}) => {
  const pathname = usePathname();
  const active = pathname === href || pathname.startsWith(`${href}/`);

  if (disabled) {
    return (
      <span
        title={`${label} (change your password first)`}
        aria-disabled="true"
        className="flex items-center justify-center lg:justify-start group-data-[open=true]/side:justify-start gap-3 py-2 md:px-2 lg:px-3 group-data-[open=true]/side:px-3 rounded-lg text-gray-400 opacity-50 cursor-not-allowed"
      >
        <Image src={icon} alt="" width={20} height={20} />
        <span className="hidden lg:block group-data-[open=true]/side:block">{label}</span>
      </span>
    );
  }

  return (
    <Link
      href={href}
      title={badge ? `${label} (${badge} waiting)` : label}
      aria-current={active ? "page" : undefined}
      className={`relative flex items-center justify-center lg:justify-start group-data-[open=true]/side:justify-start gap-3 py-2 md:px-2 lg:px-3 group-data-[open=true]/side:px-3 rounded-lg transition-colors ${
        active
          ? "bg-lamaSkyLight text-gray-900 font-medium"
          : "text-gray-500 hover:bg-gray-50 hover:text-gray-700"
      }`}
    >
      <Image src={icon} alt="" width={20} height={20} />
      <span className="hidden lg:block group-data-[open=true]/side:block">{label}</span>
      {!!badge && (
        <span
          aria-label={`${badge} waiting`}
          className="absolute top-0.5 right-0.5 lg:static lg:ml-auto group-data-[open=true]/side:static group-data-[open=true]/side:ml-auto min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-semibold leading-[18px] text-center"
        >
          {badge > 99 ? "99+" : badge}
        </span>
      )}
    </Link>
  );
};

export default MenuLink;
