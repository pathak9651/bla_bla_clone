import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import SwRegistrar from "@/components/SwRegistrar";

export const metadata = {
  title: "RideGo",
  description: "Share the journey. Go farther together.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "RideGo",
  },
  icons: {
    icon: "/icons/favicon.png",
    apple: "/icons/icon-192.png",
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#155eef",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="antialiased bg-[#f8fafc] text-[#101828]">
        <AuthProvider>
          <SwRegistrar />
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}
