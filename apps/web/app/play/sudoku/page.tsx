import type { Metadata } from "next";
import { PaidGate } from "../../../components/paid/PaidGate";
import { SudokuGame } from "../../../components/sudoku/SudokuGame";

export const metadata: Metadata = {
  title: "Sudoku · Seedrush",
};

export default async function SudokuPage({ searchParams }: { searchParams: Promise<{ mode?: string | string[] }> }) {
  const { mode } = await searchParams;
  return mode === "paid" ? <PaidGate game="sudoku" /> : <SudokuGame />;
}
