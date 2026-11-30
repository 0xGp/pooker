"use client";

export interface HuntNode {
  id: string;
  label: string;
  blurb: string;
  url: string;
  ring: 0 | 1 | 2;
  x: number;
  y: number;
  open: boolean;
  reachable: boolean;
}

export interface HuntEdge {
  from: string;
  to: string;
  label: string;
}

interface Props {
  nodes: readonly HuntNode[];
  edges: readonly HuntEdge[];
  openCount: number;
  total: number;
  activeId: string | null;
  onSelect: (id: string) => void;
}

export function DocHuntGraph({ nodes, edges, openCount, total, activeId, onSelect }: Props) {
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));

  return (
    <div className="cw-graph" aria-label="Zama docs hunt graph">
      <div className="cw-graph__head">
        <strong>Doc hunt</strong>
        <span>
          {openCount}/{total} connected · glowing nodes are free — no guess burned
        </span>
      </div>
      <div className="cw-graph__canvas">
        <svg className="cw-graph__edges" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          {edges.map((e) => {
            const a = byId[e.from];
            const b = byId[e.to];
            if (!a || !b) return null;
            const lit = a.open && b.open;
            const warm = (a.open && b.reachable) || (b.open && a.reachable);
            return (
              <line
                key={`${e.from}-${e.to}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                className={`cw-graph__line ${lit ? "is-lit" : warm ? "is-warm" : ""}`}
              />
            );
          })}
        </svg>
        {nodes.map((n) => (
          <button
            key={n.id}
            type="button"
            className={`cw-graph__node ring-${n.ring} ${n.open ? "is-open" : ""} ${n.reachable ? "is-reach" : ""} ${activeId === n.id ? "is-active" : ""}`}
            style={{ left: `${n.x}%`, top: `${n.y}%` }}
            disabled={!n.open && !n.reachable}
            onClick={() => onSelect(n.id)}
            title={n.open || n.reachable ? n.label : "Connect a neighbour first"}
          >
            <span className="cw-graph__node-label">{n.open ? n.label : n.reachable ? "· · ·" : "·"}</span>
            <span className="cw-graph__node-ring">{n.ring === 2 ? "word" : n.ring === 1 ? "idea" : "docs"}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
