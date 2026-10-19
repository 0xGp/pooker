import type { Metadata } from "next";
import { PaidGate } from "../../../components/paid/PaidGate";
import { SnakeGame } from "../../../components/snake/SnakeGame";

export const metadata: Metadata = {
  title: "Snake · Seedrush",
};

export default async function SnakePage({ searchParams }: { searchParams: Promise<{ mode?: string | string[] }> }) {
  const { mode } = await searchParams;
  return mode === "paid" ? <PaidGate game="snake" /> : <SnakeGame />;
}
