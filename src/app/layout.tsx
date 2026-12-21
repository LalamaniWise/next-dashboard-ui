import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { ToastContainer } from "react-toastify";
import PwaRegister from "@/components/app/PwaRegister";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Capital Mathematics Studies", template: "%s" },
  description: "Mathematics and science tutoring: one-on-one, groups, house calls and online.",
  appleWebApp: { capable: true, title: "CMS", statusBarStyle: "default" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export const viewport = { themeColor: "#4f46e5" };

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={inter.className}>
        {children}
        <PwaRegister />
        <ToastContainer position="bottom-right" theme="dark" />
      </body>
    </html>
  );
}
