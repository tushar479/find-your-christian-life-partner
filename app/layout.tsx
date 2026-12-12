import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const siteName = "Find Your Christian Life Partner";
const siteDescription =
  "A marriage-focused community for Christians seeking a genuine life partner.";
const previewImage = "/social-preview.png";

export const metadata: Metadata = {
  metadataBase: new URL("https://findyourchristianlifepartner.com"),
  title: siteName,
  description: siteDescription,
  openGraph: {
    title: siteName,
    description: siteDescription,
    url: "https://findyourchristianlifepartner.com",
    siteName,
    images: [
      {
        url: previewImage,
        width: 1200,
        height: 630,
        alt: "Find Your Christian Life Partner",
      },
    ],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: siteName,
    description: siteDescription,
    images: [previewImage],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
