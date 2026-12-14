// Pure layout maths for the Topology screen: a forest built from each device's
// "Connects through" (upstream_domain) setting, laid out as a tidy tree.

import type { DeviceRecord } from "./api";

export const NODE_WIDTH = 224;
export const NODE_HEIGHT = 68;
export const GAP_X = 24;
export const GAP_Y = 56;
export const PAD = 16;

export type PlacedNode = { device: DeviceRecord; x: number; y: number; depth: number };
export type Edge = { parent: number; child: number };

export type Topology = {
  /** Devices with at least one link, positioned on the canvas. */
  nodes: PlacedNode[];
  edges: Edge[];
  width: number;
  height: number;
  /** Devices with no upstream and nothing behind them. */
  unlinked: DeviceRecord[];
  /** device id -> parent id (absent for roots). */
  parentOf: Map<number, number>;
  /** device id -> direct child ids. */
  childrenOf: Map<number, number[]>;
};

export function buildTopology(devices: DeviceRecord[]): Topology {
  const byDomain = new Map<string, DeviceRecord>();
  for (const device of devices) {
    const key = device.domain_name.trim().toLowerCase();
    if (key && !byDomain.has(key)) byDomain.set(key, device);
  }

  const parentOf = new Map<number, number>();
  for (const device of devices) {
    const key = (device.upstream_domain ?? "").trim().toLowerCase();
    const parent = key ? byDomain.get(key) : undefined;
    // An unknown upstream, or a device pointing at itself, makes a root.
    if (parent && parent.id !== device.id) parentOf.set(device.id, parent.id);
  }

  // Break cycles: walk up from every device; if the walk loops, cut the link
  // that closes the loop so that device becomes a root.
  for (const device of devices) {
    const seen = new Set<number>([device.id]);
    let current = device.id;
    for (;;) {
      const parent = parentOf.get(current);
      if (parent === undefined) break;
      if (seen.has(parent)) {
        parentOf.delete(current);
        break;
      }
      seen.add(parent);
      current = parent;
    }
  }

  const sorted = [...devices].sort((a, b) => a.device_name.localeCompare(b.device_name));
  const byId = new Map(devices.map((device) => [device.id, device]));
  const childrenOf = new Map<number, number[]>();
  for (const device of sorted) {
    const parent = parentOf.get(device.id);
    if (parent !== undefined) childrenOf.set(parent, [...(childrenOf.get(parent) ?? []), device.id]);
  }

  const roots = sorted.filter((device) => !parentOf.has(device.id));
  const unlinked = roots.filter((device) => !childrenOf.has(device.id));
  const treeRoots = roots.filter((device) => childrenOf.has(device.id));

  const nodes: PlacedNode[] = [];
  const edges: Edge[] = [];
  let nextSlot = 0;
  let maxDepth = 0;
  const step = NODE_WIDTH + GAP_X;

  // Leaves take consecutive slots; a parent sits centred over its children.
  function place(id: number, depth: number): number {
    maxDepth = Math.max(maxDepth, depth);
    const kids = childrenOf.get(id) ?? [];
    let centre: number;
    if (kids.length === 0) {
      centre = nextSlot++ * step;
    } else {
      const centres = kids.map((kid) => {
        edges.push({ parent: id, child: kid });
        return place(kid, depth + 1);
      });
      centre = (centres[0] + centres[centres.length - 1]) / 2;
    }
    nodes.push({
      device: byId.get(id)!,
      x: PAD + centre,
      y: PAD + depth * (NODE_HEIGHT + GAP_Y),
      depth,
    });
    return centre;
  }

  for (const root of treeRoots) place(root.id, 0);

  const width = nextSlot === 0 ? 0 : PAD * 2 + nextSlot * step - GAP_X;
  const height = nodes.length === 0 ? 0 : PAD * 2 + (maxDepth + 1) * NODE_HEIGHT + maxDepth * GAP_Y;
  return { nodes, edges, width, height, unlinked, parentOf, childrenOf };
}

/** Ids from `id` up to its root, nearest first, not including `id`. */
export function ancestorsOf(id: number, parentOf: Map<number, number>): number[] {
  const out: number[] = [];
  let parent = parentOf.get(id);
  while (parent !== undefined && !out.includes(parent)) {
    out.push(parent);
    parent = parentOf.get(parent);
  }
  return out;
}

/** Every id behind `id` (children, their children, and so on). */
export function descendantsOf(id: number, childrenOf: Map<number, number[]>): number[] {
  const out: number[] = [];
  const queue = [...(childrenOf.get(id) ?? [])];
  while (queue.length) {
    const next = queue.shift()!;
    if (out.includes(next)) continue;
    out.push(next);
    queue.push(...(childrenOf.get(next) ?? []));
  }
  return out;
}

/**
 * The dot-suffix every hostname shares (".frontline.local"), or "" when there
 * is none. Map nodes leave it off so the part that differs stays readable.
 */
export function sharedHostSuffix(devices: DeviceRecord[]): string {
  const hosts = devices.map((device) => device.domain_name.trim().toLowerCase()).filter(Boolean);
  if (hosts.length < 2) return "";
  let shared = hosts[0].split(".").slice(1);
  for (const host of hosts.slice(1)) {
    const labels = host.split(".").slice(1);
    let keep = 0;
    while (
      keep < shared.length &&
      keep < labels.length &&
      shared[shared.length - 1 - keep] === labels[labels.length - 1 - keep]
    ) {
      keep += 1;
    }
    shared = keep === 0 ? [] : shared.slice(-keep);
    if (shared.length === 0) return "";
  }
  return `.${shared.join(".")}`;
}
