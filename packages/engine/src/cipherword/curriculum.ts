/**
 * Cipherword Academy — Zama FHE learning path (easy → advanced).
 * Words are sealed answers; hints teach Protocol concepts without dumping plaintext.
 * Sources: docs.zama.org/protocol, zama.org/developer-hub, github.com/zama-ai/awesome-zama
 */

export type TrackId = "easy" | "medium" | "hard" | "advanced";

export interface TrackMeta {
  readonly id: TrackId;
  readonly label: string;
  readonly tagline: string;
  readonly docsFocus: string;
  readonly docsUrl: string;
  readonly hintBudget: number;
}

export interface WordLesson {
  readonly word: string;
  readonly track: TrackId;
  /** Short Zama concept the word stands for. */
  readonly concept: string;
  /** Progressive hints: lesson first, then soft word clue. Never the full answer. */
  readonly hints: readonly string[];
  readonly learnUrl: string;
}

/** Doc-hunt graph: connect Zama research nodes to deduce the sealed word. */
export interface DocGraphNode {
  readonly id: string;
  readonly label: string;
  readonly blurb: string;
  readonly url: string;
  /** 0 = entry docs, 1 = concept, 2 = near-word clue */
  readonly ring: 0 | 1 | 2;
  readonly x: number;
  readonly y: number;
}

export interface DocGraphEdge {
  readonly from: string;
  readonly to: string;
  readonly label: string;
}

export interface DocGraph {
  readonly nodes: readonly DocGraphNode[];
  readonly edges: readonly DocGraphEdge[];
  readonly startIds: readonly string[];
}

export const TRACKS: readonly TrackMeta[] = [
  {
    id: "easy",
    label: "Easy · App layer",
    tagline: "Shield, Send, Earn, Swap — what Zama apps do for users",
    docsFocus: "Developer Hub apps + SDK token flows",
    docsUrl: "https://www.zama.org/developer-hub",
    hintBudget: 3,
  },
  {
    id: "medium",
    label: "Medium · Solidity FHE",
    tagline: "euint, eq, allow — write confidential contracts",
    docsFocus: "Types, operations, ACL",
    docsUrl: "https://docs.zama.org/protocol/solidity-guides/smart-contract/types",
    hintBudget: 3,
  },
  {
    id: "hard",
    label: "Hard · Protocol ops",
    tagline: "rand, select, handles — computation under encryption",
    docsFocus: "Randomness, select, encrypted inputs",
    docsUrl: "https://docs.zama.org/protocol/solidity-guides/smart-contract/operations",
    hintBudget: 3,
  },
  {
    id: "advanced",
    label: "Advanced · Onchain finance",
    tagline: "ERC-7984, cUSDT, vaults — confidential money",
    docsFocus: "Confidential tokens + Season 5 rewards",
    docsUrl: "https://docs.zama.org/protocol",
    hintBudget: 2,
  },
] as const;

/** Curated 5-letter Zama vocabulary by track. */
export const LESSONS: readonly WordLesson[] = [
  // —— Easy: Hub apps (Shield / Unshield / Send / Earn / Swap) ——
  {
    word: "CLOAK",
    track: "easy",
    concept: "Hub App · Shield — public ERC-20 → confidential token",
    hints: [
      "Developer Hub · Shield: turn public tokens into confidential balances you can compute on.",
      "SDK: wrappedToken.shield(amount) starts the confidential wrap flow.",
      "Synonym for covering something (5 letters) — the Shield metaphor.",
    ],
    learnUrl: "https://docs.zama.org/protocol/sdk/guides/shield-tokens",
  },
  {
    word: "TOKEN",
    track: "easy",
    concept: "Confidential Tokens stay encrypted onchain",
    hints: [
      "Developer Hub · Confidential Tokens: balances that explorers cannot read.",
      "If the amount were public, private finance games die — same litmus as Season 5.",
      "Category: the unit of onchain value (5 letters).",
    ],
    learnUrl: "https://www.zama.org/developer-hub",
  },
  {
    word: "VAULT",
    track: "easy",
    concept: "Confidential Vaults — strategy without leaking positions",
    hints: [
      "Hub · Confidential Vaults: deposit/earn while positions stay sealed.",
      "Public vault ledgers leak alpha; FHE keeps strategy private.",
      "Starts with V — think locked storage.",
    ],
    learnUrl: "https://www.zama.org/developer-hub",
  },
  {
    word: "SWAPS",
    track: "easy",
    concept: "Confidential Swap — trade without telegraphing size",
    hints: [
      "Hub · Confidential Swap: exchange assets without broadcasting size to MEV.",
      "Transparency kills fair trading; encrypted amounts restore it.",
      "Plural of a familiar DEX verb.",
    ],
    learnUrl: "https://www.zama.org/developer-hub",
  },
  {
    word: "SENDS",
    track: "easy",
    concept: "Send confidential value to another address",
    hints: [
      "Hub App · Send: transfer confidential tokens peer-to-peer.",
      "ACL decides who may decrypt or use the ciphertext handle.",
      "Plural verb for transferring value.",
    ],
    learnUrl: "https://docs.zama.org/protocol/sdk/guides/shield-tokens",
  },
  {
    word: "EARNS",
    track: "easy",
    concept: "Earn yield without public position sizes",
    hints: [
      "Hub App · Earn: grow balances while amounts stay encrypted.",
      "Season 5 rewards themselves ship as confidential USD (cUSDT).",
      "Plural of making yield.",
    ],
    learnUrl: "https://www.zama.org/developer-hub",
  },
  {
    word: "PROOF",
    track: "easy",
    concept: "Decryption proof required to finalize unshield",
    hints: [
      "Unshield waits for a decryption proof before public ERC-20 returns.",
      "SDK orchestrates unwrap → finalize; you don't invent crypto by hand.",
      "Evidence that a decryption is valid (5 letters).",
    ],
    learnUrl: "https://docs.zama.org/protocol/sdk/guides/unshield-tokens",
  },
  {
    word: "CHAIN",
    track: "easy",
    concept: "Zama Protocol runs confidential contracts on L1/L2",
    hints: [
      "Protocol docs: confidential dApps on any L1 or L2 via FHEVM.",
      "Solidity is enough — encrypted types mark what stays private.",
      "Where blocks live (5 letters).",
    ],
    learnUrl: "https://docs.zama.org/protocol",
  },

  // —— Medium: types + ACL ——
  {
    word: "EUINT",
    track: "medium",
    concept: "euint* — encrypted unsigned integers (euint8…euint256)",
    hints: [
      "Solidity Guides · Supported types: euint8, euint16, … are encrypted ints, not plain uint.",
      "Prefix e- marks encrypted; bit width picks the type.",
      "Cipherword seals letters as euint8 codes — this word is that type family.",
    ],
    learnUrl: "https://docs.zama.org/protocol/solidity-guides/smart-contract/types",
  },
  {
    word: "EBOOL",
    track: "medium",
    concept: "ebool — encrypted boolean from FHE.eq / comparisons",
    hints: [
      "FHE.eq(a,b) returns ebool — encrypted true/false, never a plaintext bool.",
      "Green/yellow tiles in Cipherword are the decryptable view of those comparisons.",
      "Encrypted sibling of bool (5 letters).",
    ],
    learnUrl: "https://docs.zama.org/protocol/solidity-guides/smart-contract/operations",
  },
  {
    word: "ALLOW",
    track: "medium",
    concept: "FHE.allow — ACL grant so an address may use a ciphertext",
    hints: [
      "ACL · FHE.allow(value, address) grants permanent access to a handle.",
      "allowThis → contract; allowTransient → this tx only; makePubliclyDecryptable is separate.",
      "English verb for granting permission (5 letters).",
    ],
    learnUrl: "https://docs.zama.org/protocol/solidity-guides/smart-contract/acl",
  },
  {
    word: "INPUT",
    track: "medium",
    concept: "Encrypted inputs from the client into the contract",
    hints: [
      "Encrypted Inputs: users submit ciphertexts with proofs, not plaintext secrets.",
      "Guess letters can be public; the sealed answer must stay an encrypted input/state.",
      "What you feed into a function.",
    ],
    learnUrl: "https://docs.zama.org/protocol/solidity-guides/smart-contract/inputs",
  },
  {
    word: "TYPES",
    track: "medium",
    concept: "Pick euint width for each sealed field",
    hints: [
      "Choosing euint8 vs euint64 is part of confidential contract design.",
      "Wordle letters fit euint8 (A–Z); balances often need euint64.",
      "Plural of Solidity data kinds.",
    ],
    learnUrl: "https://docs.zama.org/protocol/solidity-guides/smart-contract/types",
  },
  {
    word: "MATCH",
    track: "medium",
    concept: "Equality under FHE — compare without revealing operands",
    hints: [
      "Operations · FHE.eq compares encrypted values and yields ebool.",
      "That is how Cipherword marks a green tile without publishing the answer.",
      "Synonym for equality check (5 letters).",
    ],
    learnUrl: "https://docs.zama.org/protocol/solidity-guides/smart-contract/operations",
  },

  // —— Hard: protocol ops ——
  {
    word: "RANDS",
    track: "hard",
    concept: "FHE.randEuint* — onchain encrypted randomness",
    hints: [
      "Random numbers · FHE.randEuintX() must run in a transaction, not eth_call.",
      "Season 5 fairness: chance should be onchain and verifiable.",
      "Plural shorthand for encrypted random draws (5 letters).",
    ],
    learnUrl: "https://docs.zama.org/protocol/solidity-guides/smart-contract/operations/random",
  },
  {
    word: "BOUND",
    track: "hard",
    concept: "Bounded rand needs power-of-two upperBound",
    hints: [
      "Bounded random returns [0, upperBound-1] and upperBound must be a power of two.",
      "Deck sizes and word indexes often scale into the next power of two.",
      "Upper limit word (5 letters).",
    ],
    learnUrl: "https://docs.zama.org/protocol/solidity-guides/smart-contract/operations/random",
  },
  {
    word: "PICKS",
    track: "hard",
    concept: "FHE.select — pick ifTrue/ifFalse under an ebool",
    hints: [
      "FHE.select(ebool, ifTrue, ifFalse) chooses a value without leaking the branch.",
      "Yellow-tile duplicate logic can stay sealed with select + counters.",
      "Plural of choosing one path (5 letters).",
    ],
    learnUrl: "https://docs.zama.org/protocol/solidity-guides/smart-contract/operations",
  },
  {
    word: "INDEX",
    track: "hard",
    concept: "Ciphertext handle/index — the onchain pointer ACL protects",
    hints: [
      "ACL attaches to ciphertext handles; allowing an address unlocks decrypt/compute rights.",
      "A mined receipt ≠ decryptable yet — wait for the handle to be ready.",
      "Pointer into a structure (5 letters).",
    ],
    learnUrl: "https://docs.zama.org/protocol/solidity-guides/smart-contract/acl",
  },
  {
    word: "RELAY",
    track: "hard",
    concept: "Session keys + relays batch moves without wallet popups",
    hints: [
      "Advanced dApps relay EIP-712 session signatures so play stays smooth.",
      "Confidential games still need UX that feels simple — a Season 5 judging bar.",
      "Forwarder pattern (5 letters).",
    ],
    learnUrl: "https://docs.zama.org/protocol",
  },
  {
    word: "BATCH",
    track: "hard",
    concept: "Batch encrypted ops / draws to fit gas realities",
    hints: [
      "FHE gas is real — examples batch draws and moves across txs.",
      "Cipherword keeps state tiny (5 letters) so Sepolia E2E stays demoable.",
      "Group of work items (5 letters).",
    ],
    learnUrl: "https://github.com/zama-ai/awesome-zama",
  },

  // —— Advanced: finance + ERC-7984 ——
  {
    word: "CUSDT",
    track: "advanced",
    concept: "cUSDT — confidential USD rewards (ERC-7984)",
    hints: [
      "Season 5 pays winners in cUSDT on ERC-7984 via the Zama Protocol.",
      "Same privacy story as Confidential Tokens on the Developer Hub.",
      "Confidential stable ticker (5 letters).",
    ],
    learnUrl: "https://www.zama.org/post/zama-developer-program-mainnet-season-5-confidential-gaming",
  },
  {
    word: "STAKE",
    track: "advanced",
    concept: "Protocol staking / operator economics stay programmable",
    hints: [
      "Protocol Apps cover governance, staking, wrappers, registries.",
      "Confidential stake amounts can use the same euint + ACL pattern.",
      "Lock value to participate (5 letters).",
    ],
    learnUrl: "https://docs.zama.org/protocol",
  },
  {
    word: "WRAPS",
    track: "advanced",
    concept: "Confidential wrappers bridge public ↔ encrypted tokens",
    hints: [
      "Shield/unshield are wrapper flows around confidential token standards.",
      "OpenZeppelin Confidential Contracts + ERC-7984 are the building blocks.",
      "Plural of wrapping an asset.",
    ],
    learnUrl: "https://docs.zama.org/protocol/sdk/guides/shield-tokens",
  },
  {
    word: "MINTS",
    track: "advanced",
    concept: "Mint encrypted balances with FHE.asEuint*",
    hints: [
      "ERC-7984 examples mint with FHE.asEuint64(amount) under Ownable.",
      "Amounts stay ciphertext; ownership rules stay plaintext Solidity.",
      "Plural of creating new supply.",
    ],
    learnUrl: "https://www.zama.org/developer-hub",
  },
  {
    word: "YIELD",
    track: "advanced",
    concept: "Earn confidential yield without leaking strategy",
    hints: [
      "Confidential Vaults + Earn apps exist so yield strategies stay private.",
      "Public APY boards still work; position sizes need not.",
      "Return on capital (5 letters).",
    ],
    learnUrl: "https://www.zama.org/developer-hub",
  },
  {
    word: "RULES",
    track: "advanced",
    concept: "Programmable compliance — ACL decides who decrypts what",
    hints: [
      "Developer Hub: define decryption rules in the contract for your compliance needs.",
      "Permanent vs transient allow is how games grant tile colors only to the solver.",
      "Plural of what ACL encodes (5 letters).",
    ],
    learnUrl: "https://docs.zama.org/protocol/solidity-guides/smart-contract/acl",
  },
] as const;

export function lessonsFor(track: TrackId): WordLesson[] {
  return LESSONS.filter((l) => l.track === track && l.word.length === 5);
}

export function trackMeta(track: TrackId): TrackMeta {
  return TRACKS.find((t) => t.id === track)!;
}

/** Build a per-lesson Zama docs graph players walk to hunt the word. */
export function buildDocGraph(lesson: WordLesson): DocGraph {
  const meta = trackMeta(lesson.track);
  const h0 = lesson.hints[0] ?? lesson.concept;
  const h1 = lesson.hints[1] ?? lesson.concept;
  const h2 = lesson.hints[2] ?? `Five letters tied to: ${lesson.concept}`;
  const conceptLabel =
    lesson.concept.split("—")[0]?.split("·").pop()?.trim().slice(0, 20) || "Concept";

  const nodes: DocGraphNode[] = [
    {
      id: "protocol",
      label: "Protocol",
      blurb: "docs.zama.org — confidential smart contracts with FHE on L1/L2.",
      url: "https://docs.zama.org/protocol",
      ring: 0,
      x: 18,
      y: 20,
    },
    {
      id: "hub",
      label: "Dev Hub",
      blurb: `${meta.docsFocus}. Hub apps & guides for this track.`,
      url: meta.docsUrl,
      ring: 0,
      x: 82,
      y: 20,
    },
    {
      id: "concept",
      label: conceptLabel,
      blurb: h0,
      url: lesson.learnUrl,
      ring: 1,
      x: 50,
      y: 46,
    },
    {
      id: "detail",
      label: "Doc detail",
      blurb: h1,
      url: lesson.learnUrl,
      ring: 1,
      x: 22,
      y: 74,
    },
    {
      id: "target",
      label: "?????",
      blurb: h2,
      url: lesson.learnUrl,
      ring: 2,
      x: 78,
      y: 74,
    },
  ];

  const edges: DocGraphEdge[] = [
    { from: "protocol", to: "concept", label: "read" },
    { from: "hub", to: "concept", label: "apps" },
    { from: "concept", to: "detail", label: "deeper" },
    { from: "concept", to: "target", label: "name it" },
    { from: "detail", to: "target", label: "clue" },
  ];

  return { nodes, edges, startIds: ["protocol", "hub"] };
}

export function pickLesson(track: TrackId, seed: number): WordLesson {
  const pool = lessonsFor(track);
  if (pool.length === 0) throw new Error(`no lessons for ${track}`);
  const s = seed >>> 0 || 1;
  return pool[s % pool.length]!;
}
