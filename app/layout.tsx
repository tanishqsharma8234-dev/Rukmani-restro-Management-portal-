import type { Metadata, Viewport } from "next";
import { Fraunces, Manrope } from "next/font/google";
import "./globals.css";

/* Same brand typography as the public website */
const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Rukmani Restro & Hotel — Management Portal",
    template: "%s | Rukmani Portal",
  },
  description:
    "Private hotel management portal for Rukmani Restro & Hotel, Achrol — rooms, bookings, kitchen, housekeeping, billing.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#14100c",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${fraunces.variable} ${manrope.variable}`}>
      <body className="min-h-screen bg-ink-950 font-sans text-sand-100 antialiased">
        {children}
      </body>
    </html>
  );
}
