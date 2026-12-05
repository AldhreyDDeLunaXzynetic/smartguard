import type {
  Metadata,
} from "next";
import Script from "next/script";

import "./globals.css";

import BasicAppShell from "@/components/navigation/basic-app-shell";
import ServiceWorkerRegister from "@/components/pwa/service-worker-register";

export const metadata: Metadata = {
  title: "SmartGuard",
  description:
    "IoT-Based Smart Plug Monitoring and Protection System",
};

const THEME_BOOTSTRAP_SCRIPT = `
(function () {
    var theme = "light";

    try {
        var raw =
            window.localStorage.getItem(
                "smartguard-ui-settings"
            );

        if (raw) {
            var parsed =
                JSON.parse(raw);

            if (
                parsed &&
                parsed.appearance === "dark"
            ) {
                theme = "dark";
            }
        }
    } catch (error) {
        theme = "light";
    }

    document.documentElement.dataset.smartguardTheme =
        theme;

    document.documentElement.style.colorScheme =
        theme;
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children:
  React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-smartguard-theme="light"
      suppressHydrationWarning
    >
      <body>
        <Script
          id="smartguard-theme-bootstrap"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html:
              THEME_BOOTSTRAP_SCRIPT,
          }}
        />
        <ServiceWorkerRegister />
        <BasicAppShell>
          {children}
        </BasicAppShell>
      </body>
    </html>
  );
}
