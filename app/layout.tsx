import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Eyedraw — Draw with your gaze",
  description: "Collaborative canvas. Draw with your eyes; quick blink = line width, long blink = new colour.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
