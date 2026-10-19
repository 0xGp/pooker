import type { Metadata } from "next";
import { PaddleGame } from "../../../components/paddle/PaddleGame";
import { PaidGate } from "../../../components/paid/PaidGate";

export const metadata: Metadata = {
  title: "Paddle Duel · Seedrush",
};

export default async function PaddlePage({ searchParams }: { searchParams: Promise<{ mode?: string | string[] }> }) {
  const { mode } = await searchParams;
  return mode === "paid" ? <PaidGate game="paddle" /> : <PaddleGame />;
}
