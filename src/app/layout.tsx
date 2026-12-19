import type { Metadata } from "next";
import localFont from "next/font/local";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

/**
 * Original typography restored via locally hosted files (offline-safe).
 * CSS variable names keep the established Tailwind mappings in globals.css.
 */
const dmSans = localFont({
  src: [
    { path: "../fonts/dm-sans/DM-Sans.ttf", weight: "100 1000", style: "normal" },
    { path: "../fonts/dm-sans/DM-Sans-Italic.ttf", weight: "100 1000", style: "italic" },
  ],
  variable: "--font-geist-sans",
  display: "swap",
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
});

const jetbrainsMono = localFont({
  src: [
    {
      path: "../fonts/jetbrains-mono/JetBrainsMono-400.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "../fonts/jetbrains-mono/JetBrainsMono-400-Italic.woff2",
      weight: "400",
      style: "italic",
    },
    {
      path: "../fonts/jetbrains-mono/JetBrainsMono-500.woff2",
      weight: "500",
      style: "normal",
    },
    {
      path: "../fonts/jetbrains-mono/JetBrainsMono-600.woff2",
      weight: "600",
      style: "normal",
    },
    {
      path: "../fonts/jetbrains-mono/JetBrainsMono-700.woff2",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--font-geist-mono",
  display: "swap",
  fallback: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
});

export const metadata: Metadata = {
  description: "Arkah Lighting Portal",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${dmSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <head>
        <title>Arkah Lighting</title>
      </head>
      <body className={`${dmSans.className} min-h-full flex flex-col`}>
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem={false}
        >
          {children}
          <Toaster position="bottom-right" />
        </ThemeProvider>
      </body>
    </html>
  );
}
