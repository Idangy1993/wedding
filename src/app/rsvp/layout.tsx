import { Newsreader } from "next/font/google";
import type { ReactNode } from "react";

const newsreader = Newsreader({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-ceremony",
});

export default function RsvpLayout({ children }: { children: ReactNode }) {
  return (
    <div
      className={`${newsreader.variable} min-h-dvh bg-[#F6F1EA] text-[#1A1714]`}
    >
      {children}
    </div>
  );
}
