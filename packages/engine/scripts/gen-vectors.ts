import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { VECTOR_SPECS, computeVector } from "../src/testing/vectors";

const out = fileURLToPath(new URL("../fixtures/tetris-vectors.json", import.meta.url));
const vectors = VECTOR_SPECS.map((spec) => ({ spec, expected: computeVector(spec) }));
writeFileSync(out, `${JSON.stringify({ engineVersion: 1, ruleset: "tetris-v1", vectors }, null, 2)}\n`);
console.log(`wrote ${vectors.length} vectors to ${out}`);
