import { EventEmitter } from "node:events";

export type CcEvent =
  | { type: "match"; matchId: string; moveN: number }
  | { type: "chat"; matchId: string; messageId: number }
  | { type: "queue"; deviceId: string; matchId?: string; status: string };

const globalForBus = globalThis as unknown as { ccBus?: EventEmitter };

function bus(): EventEmitter {
  if (!globalForBus.ccBus) {
    globalForBus.ccBus = new EventEmitter();
    globalForBus.ccBus.setMaxListeners(200);
  }
  return globalForBus.ccBus;
}

export function publishCc(event: CcEvent): void {
  bus().emit("cc", event);
  if (event.type === "match" || event.type === "chat") {
    bus().emit(`match:${event.matchId}`, event);
  }
  if (event.type === "queue") {
    bus().emit(`device:${event.deviceId}`, event);
  }
}

export function subscribeMatch(matchId: string, fn: (e: CcEvent) => void): () => void {
  const channel = `match:${matchId}`;
  bus().on(channel, fn);
  return () => bus().off(channel, fn);
}

export function subscribeDevice(deviceId: string, fn: (e: CcEvent) => void): () => void {
  const channel = `device:${deviceId}`;
  bus().on(channel, fn);
  return () => bus().off(channel, fn);
}
