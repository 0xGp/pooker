import type { Metadata } from "next";
import { CiphercheckGame } from "../components/ciphercheck/CiphercheckGame";

export const metadata: Metadata = {
  title: "Hidden Checkers",
  description: "Checkers where far pieces stay hidden until you get close. Pay coins to peek.",
};

export default function HomePage() {
  return <CiphercheckGame />;
}
