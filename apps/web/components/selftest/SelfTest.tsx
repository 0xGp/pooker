"use client";

import { useEffect, useState } from "react";
import fixture from "@skill-arena/engine/fixtures/tetris-vectors.json";
import { computeVector, type VectorResult, type VectorSpec } from "@skill-arena/engine/testing";
import { CheckIcon, CrossIcon } from "../icons";

interface Row {
  spec: VectorSpec;
  expected: VectorResult;
  actual: VectorResult | null;
  pass: boolean;
  ms: number;
}

function same(a: VectorResult, b: VectorResult): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function SelfTest() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [agent, setAgent] = useState("");

  useEffect(() => {
    setAgent(navigator.userAgent);
    const timer = window.setTimeout(() => {
      const out: Row[] = fixture.vectors.map((v) => {
        const spec = v.spec as VectorSpec;
        const t0 = performance.now();
        const actual = computeVector(spec);
        return { spec, expected: v.expected, actual, pass: same(actual, v.expected), ms: performance.now() - t0 };
      });
      setRows(out);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const passed = rows?.filter((r) => r.pass).length ?? 0;
  const status = rows === null ? "running" : passed === rows.length ? "pass" : "fail";

  return (
    <>
      <p className="selftest__summary" data-testid="selftest-summary" data-status={status} role="status">
        {rows === null ? (
          "Replaying test runs…"
        ) : (
          <>
            {status === "pass" ? <CheckIcon /> : <CrossIcon />} {passed} of {rows.length} runs match the recorded results
            exactly.
          </>
        )}
      </p>
      <div className="table-scroll">
      <table className="table selftest__table">
        <caption className="sr-only">Determinism self-test results</caption>
        <thead>
          <tr>
            <th scope="col">Run</th>
            <th scope="col" className="num">
              Expected score
            </th>
            <th scope="col" className="num">
              This browser
            </th>
            <th scope="col" className="selftest__hash">
              State hash
            </th>
            <th scope="col">Result</th>
          </tr>
        </thead>
        <tbody>
          {fixture.vectors.map((v, i) => {
            const row = rows?.[i];
            return (
              <tr key={`${v.spec.player}-${v.spec.script}`}>
                <td className="selftest__run">
                  <span>{v.spec.player} /</span> <span>{v.spec.script}</span>
                </td>
                <td className="num">{v.expected.score.toLocaleString()}</td>
                <td className="num">{row?.actual ? row.actual.score.toLocaleString() : "…"}</td>
                <td className="selftest__hash">
                  <code>{row?.actual?.hash ?? "…"}</code>
                </td>
                <td>{row ? (row.pass ? "Match" : "MISMATCH") : "…"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
      <p className="muted selftest__agent">Browser: {agent || "…"}</p>
    </>
  );
}
