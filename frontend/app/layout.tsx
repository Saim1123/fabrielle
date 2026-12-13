import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ShoppingBagProvider } from "./shopping-bag-provider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Fabrielle | Pakistani Ready-to-Wear",
    template: "%s | Fabrielle",
  },
  description:
    "Discover Fabrielle, a Pakistani womenswear label bringing considered ready-to-wear to the moments that matter.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ShoppingBagProvider>{children}</ShoppingBagProvider>
      </body>
    </html>
  );
}
