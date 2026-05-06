import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BookView",
  description: "图书馆优先的 AI 智能图书分析工作台",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}

