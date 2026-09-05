import type {
  Metadata,
} from "next";

import "./globals.css";

import BasicAppShell from "@/components/navigation/basic-app-shell";

export const metadata: Metadata = {
  title: "SmartGuard",
  description:
    "IoT-Based Smart Plug Monitoring and Protection System",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <BasicAppShell>
          {children}
        </BasicAppShell>
      </body>
    </html>
  );
}