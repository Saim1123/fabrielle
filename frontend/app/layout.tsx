import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { GeistSerif } from "geist/font/serif";
import "./globals.css";
import { ShoppingBagProvider } from "./shopping-bag-provider";
import { WishlistProvider } from "./wishlist-provider";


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
      className={`${GeistSans.variable} ${GeistMono.variable} ${GeistSerif.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ShoppingBagProvider><WishlistProvider>{children}</WishlistProvider></ShoppingBagProvider>
      </body>
    </html>
  );
}
