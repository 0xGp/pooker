import type { Metadata } from "next";
import { CiphercheckLive } from "../components/ciphercheck/CiphercheckLive";

export const metadata: Metadata = {
  title: "Pooker · Live",
  description: "Pooker — fog checkers online: auto wallet, vs Computer, random PvP, Peek, chat.",
};

export default function HomePage() {
  return <CiphercheckLive />;
}
