import type { Metadata } from "next";
import { PookerConfidential } from "../components/ciphercheck/PookerConfidential";

export const metadata: Metadata = {
  title: "Pooker",
  description: "Pooker — hidden checkers. Locked pieces on-chain. Get close or Peek to see enemies.",
};

export default function HomePage() {
  return <PookerConfidential />;
}
