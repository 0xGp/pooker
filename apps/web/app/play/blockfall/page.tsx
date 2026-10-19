import type { Metadata } from "next";
import { BlockfallGame } from "../../../components/blockfall/BlockfallGame";
import { PaidGate } from "../../../components/paid/PaidGate";

export const metadata: Metadata = {
  title: "Blockfall · Seedrush",
};

export default async function BlockfallPage({ searchParams }: { searchParams: Promise<{ mode?: string | string[] }> }) {
  const { mode } = await searchParams;
  return mode === "paid" ? <PaidGate game="blockfall" /> : <BlockfallGame />;
}
