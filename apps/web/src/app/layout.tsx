import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AARISE ONE Ads — Independent Advertising Network",
  description:
    "Enterprise advertising network connecting independent advertisers and approved publishers.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
