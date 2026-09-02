import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SmartGuard",
  description: "IoT-Based Smart Plug Monitoring and Protection System",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}