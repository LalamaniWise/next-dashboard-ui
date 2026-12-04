"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

// Below lg the sidebar only shows icons. The toggle opens it as a drawer
// over the page with the labels showing; the menu items read the open
// state through the group-data-[open=true]/side variant.
const Sidebar = ({ children }: { children: React.ReactNode }) => {
  const pathname = usePathname();
  // The page the drawer was opened on, so following a link closes it
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const setOpen = (value: boolean) => setOpenOn(value ? pathname : null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenOn(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      {/* Holds the collapsed sidebar's place so the page doesn't shift */}
      {open && <div className="w-[14%] md:w-[8%] shrink-0 lg:hidden" />}
      {open && (
        <div
          aria-hidden="true"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-40 bg-black/30 lg:hidden"
        />
      )}
      <aside
        data-open={open}
        className={`group/side h-full overflow-y-auto bg-white border-r border-gray-100 lg:px-4 py-4 ${
          open
            ? "fixed inset-y-0 left-0 z-50 w-64 max-w-[85vw] px-4 shadow-xl lg:static lg:shadow-none lg:w-[16%] xl:w-[14%]"
            : "px-2 w-[14%] md:w-[8%] lg:w-[16%] xl:w-[14%]"
        }`}
      >
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-label={open ? "Close menu" : "Open menu"}
          className="lg:hidden flex items-center justify-center group-data-[open=true]/side:justify-end w-full mb-3 py-2 rounded-lg text-gray-500 hover:bg-gray-50 hover:text-gray-700"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            {open ? (
              <path d="M6 6l12 12M18 6L6 18" />
            ) : (
              <path d="M4 7h16M4 12h16M4 17h16" />
            )}
          </svg>
        </button>
        {children}
      </aside>
    </>
  );
};

export default Sidebar;
