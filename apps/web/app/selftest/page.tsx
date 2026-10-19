import type { Metadata } from "next";
import { TitleCheckIcon } from "../../components/icons";
import { SelfTest } from "../../components/selftest/SelfTest";
import { Window } from "../../components/Window";

export const metadata: Metadata = {
  title: "Determinism self-test · Seedrush",
};

export default function SelfTestPage() {
  return (
    <Window
      title="Determinism self-test"
      icon={<TitleCheckIcon />}
      headingLevel={1}
      id="selftest"
      flush
      statusbar={<span>Each row replays a fixed seed and input log. Some last the full two minutes; some top out early.</span>}
    >
      <SelfTest />
    </Window>
  );
}
