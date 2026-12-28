import type { Metadata } from "next";
import "../public/css/styles.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Any Lab Test Now | Secure Intranet",
  description: "Protected team resources, administration, and access controls.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
