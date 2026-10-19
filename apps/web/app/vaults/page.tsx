import type { Metadata } from "next";
import { VaultsView } from "../../components/paid/VaultsView";

export const metadata: Metadata = {
  title: "Daily vaults · Seedrush",
};

export default function VaultsPage() {
  return <VaultsView />;
}
