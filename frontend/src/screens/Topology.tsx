import { useEffect, useMemo, useRef, useState } from "react";
import type { DeviceRecord, DeviceStatus } from "../api";
import { useAppData } from "../AppData";
import { Banner } from "../components/Banner";
import { DeviceTypeIcon, StatusBadge } from "../components/Badges";
import { EmptyState } from "../components/EmptyState";
import { Icon } from "../components/Icon";
import { PageHeader } from "../components/PageHeader";
import { DEVICE_STATUS_LABELS, DEVICE_TYPE_LABELS } from "../format";
import { Link, navigate, useLocation } from "../router";
import {
  ancestorsOf,
  buildTopology,
  descendantsOf,
  GAP_Y,
  NODE_HEIGHT,
  NODE_WIDTH,
  sharedHostSuffix,
} from "../topologyLayout";
import "../styles/topology.css";

type Relation = "selected" | "path" | "behind" | "other" | "none";

const STATUS_CLASS: Record<DeviceStatus | "", string> = {
  online: "is-online",
  "online - active ticket": "is-ticket",
  offline: "is-offline",
  "": "is-offline",
};

function matchesSearch(device: DeviceRecord, query: string): boolean {
  return [device.device_name, device.domain_name, device.ipaddr_v4].some((value) =>
    value.toLowerCase().includes(query)
  );
}

type NodeButtonProps = {
  device: DeviceRecord;
  shortHost: string;
  parentName: string | null;
  relation: Relation;
  dimmed: boolean;
  matched: boolean;
  yours: boolean;
  onSelect: (id: number) => void;
  style?: React.CSSProperties;
  buttonRef?: (element: HTMLButtonElement | null) => void;
};

function NodeButton({
  device,
  shortHost,
  parentName,
  relation,
  dimmed,
  matched,
  yours,
  onSelect,
  style,
  buttonRef,
}: NodeButtonProps) {
  const status = device.status ? DEVICE_STATUS_LABELS[device.status] : "Unknown status";
  const label = `${device.device_name}, ${status}, ${
    parentName ? `connects through ${parentName}` : "nothing upstream"
  }${yours ? ", assigned to you" : ""}`;
  const classes = [
    "topo-node",
    STATUS_CLASS[device.status],
    relation !== "none" ? `rel-${relation}` : "",
    dimmed ? "is-dimmed" : "",
    matched ? "is-match" : "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <button
      type="button"
      ref={buttonRef}
      className={classes}
      style={style}
      aria-pressed={relation === "selected"}
      aria-label={label}
      onClick={() => onSelect(device.id)}
    >
      <DeviceTypeIcon type={device.device_type} />
      <span className="topo-node-text">
        <span className="topo-node-title" title={device.device_name}>
          {device.device_name}
        </span>
        <span className="topo-node-sub">
          <span className="topo-node-host mono" title={device.domain_name}>
            {shortHost}
          </span>
          {yours && <span className="topo-yours">Yours</span>}
        </span>
      </span>
      <span className="topo-dot" aria-hidden="true" title={status} />
    </button>
  );
}

export function Topology() {
  const { devices, persona } = useAppData();
  const { params } = useLocation();
  const [search, setSearch] = useState("");
  const nodeRefs = useRef(new Map<number, HTMLButtonElement>());

  const records = devices.data;
  const isS6 = persona?.role === "S6";
  const isSoldier = persona?.role === "Soldier";

  const topology = useMemo(() => buildTopology(records), [records]);
  const hostSuffix = useMemo(() => sharedHostSuffix(records), [records]);
  const byId = useMemo(() => new Map(records.map((device) => [device.id, device])), [records]);

  const selectedId = Number(params.get("device"));
  const selected = byId.get(selectedId) ?? null;

  const { path, behind } = useMemo(() => {
    if (!selected) return { path: [] as number[], behind: [] as number[] };
    return {
      path: ancestorsOf(selected.id, topology.parentOf),
      behind: descendantsOf(selected.id, topology.childrenOf),
    };
  }, [selected, topology]);

  const pathSet = useMemo(() => new Set(path), [path]);
  const behindSet = useMemo(() => new Set(behind), [behind]);

  const query = search.trim().toLowerCase();
  const matchIds = useMemo(
    () =>
      new Set(
        query ? records.filter((device) => matchesSearch(device, query)).map((d) => d.id) : []
      ),
    [records, query]
  );

  function relationOf(id: number): Relation {
    if (!selected) return "none";
    if (id === selected.id) return "selected";
    if (pathSet.has(id)) return "path";
    if (behindSet.has(id)) return "behind";
    return "other";
  }

  function select(id: number) {
    if (id === selectedId) return;
    navigate(`/topology?device=${id}`, { replace: true });
  }

  function clearSelection() {
    navigate("/topology", { replace: true });
  }

  // Bring the selected node into view when arriving with ?device=.
  useEffect(() => {
    if (selected) {
      nodeRefs.current.get(selected.id)?.scrollIntoView({ block: "nearest", inline: "center" });
    }
  }, [selected?.id, devices.loading]); // eslint-disable-line react-hooks/exhaustive-deps

  function nodeProps(device: DeviceRecord): Omit<NodeButtonProps, "style"> {
    const relation = relationOf(device.id);
    const matched = query !== "" && matchIds.has(device.id);
    const parentId = topology.parentOf.get(device.id);
    const host = device.domain_name;
    return {
      device,
      shortHost:
        hostSuffix && host.toLowerCase().endsWith(hostSuffix)
          ? host.slice(0, host.length - hostSuffix.length)
          : host,
      parentName: parentId !== undefined ? (byId.get(parentId)?.device_name ?? null) : null,
      relation,
      matched,
      dimmed: (selected !== null && relation === "other") || (query !== "" && !matched),
      yours: isSoldier && device.assigned_engineer === persona?.name,
      onSelect: select,
      buttonRef: (element) => {
        if (element) nodeRefs.current.set(device.id, element);
        else nodeRefs.current.delete(device.id);
      },
    };
  }

  const nodePos = new Map(topology.nodes.map((node) => [node.device.id, node]));

  function edgePath(parent: number, child: number): string {
    const from = nodePos.get(parent)!;
    const to = nodePos.get(child)!;
    const x1 = from.x + NODE_WIDTH / 2;
    const y1 = from.y + NODE_HEIGHT;
    const x2 = to.x + NODE_WIDTH / 2;
    const y2 = to.y;
    const mid = y1 + GAP_Y / 2;
    return `M${x1} ${y1}V${mid}H${x2}V${y2}`;
  }

  const edgeKind = (parent: number, child: number): "path" | "behind" | "other" | "none" => {
    if (!selected) return "none";
    const inPath = (id: number) => id === selected.id || pathSet.has(id);
    if (inPath(parent) && inPath(child)) return "path";
    const inBehind = (id: number) => id === selected.id || behindSet.has(id);
    if (inBehind(parent) && inBehind(child)) return "behind";
    return "other";
  };

  const edgeOrder = { other: 0, none: 1, behind: 2, path: 3 } as const;
  const sortedEdges = [...topology.edges]
    .map((edge) => ({ edge, kind: edgeKind(edge.parent, edge.child) }))
    .sort((a, b) => edgeOrder[a.kind] - edgeOrder[b.kind]);

  const hasTree = topology.nodes.length > 0;

  const parentOfSelected = selected ? topology.parentOf.get(selected.id) : undefined;
  const parentName = parentOfSelected !== undefined ? byId.get(parentOfSelected)?.device_name : null;
  const behindDevices = behind.map((id) => byId.get(id)).filter((d): d is DeviceRecord => !!d);

  return (
    <div className="page">
      <PageHeader
        title="Topology"
        subtitle={'How devices connect, drawn from each device\'s "Connects through" setting.'}
        actions={
          isS6 ? (
            <Link to="/devices/new" className="btn">
              <Icon name="plus" />
              Add device
            </Link>
          ) : undefined
        }
      />

      {devices.error && (
        <Banner
          tone="error"
          title="Devices could not be loaded"
          action={
            <button type="button" className="btn btn-sm" onClick={() => void devices.reload()}>
              Try again
            </button>
          }
        >
          {devices.error}
        </Banner>
      )}

      {devices.loading && records.length === 0 && (
        <div className="card topo-skeleton" aria-busy="true" aria-label="Loading the map">
          <div className="skeleton" style={{ width: NODE_WIDTH, height: NODE_HEIGHT, margin: "0 auto" }} />
          <div className="row" style={{ justifyContent: "center", gap: 24 }}>
            <div className="skeleton" style={{ width: NODE_WIDTH, height: NODE_HEIGHT }} />
            <div className="skeleton" style={{ width: NODE_WIDTH, height: NODE_HEIGHT }} />
          </div>
          <div className="row" style={{ justifyContent: "center", gap: 24 }}>
            <div className="skeleton" style={{ width: NODE_WIDTH, height: NODE_HEIGHT }} />
            <div className="skeleton" style={{ width: NODE_WIDTH, height: NODE_HEIGHT }} />
          </div>
        </div>
      )}

      {!devices.loading && !devices.error && records.length === 0 && (
        <div className="card">
          <EmptyState
            icon="topology"
            title="No devices to show"
            text="Devices appear on the map once they are registered."
            action={
              isS6 ? (
                <Link to="/devices/new" className="btn">
                  <Icon name="plus" />
                  Add device
                </Link>
              ) : undefined
            }
          />
        </div>
      )}

      {records.length > 0 && (
        <div className="stack">
          <div className="toolbar">
            <div className="search-field">
              <Icon name="search" />
              <label className="sr-only" htmlFor="topology-search">
                Find a device
              </label>
              <input
                id="topology-search"
                type="search"
                className="input"
                placeholder="Find a device by name, hostname or IP"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            {query && (
              <span className="toolbar-count" style={{ marginLeft: 0 }} role="status">
                {matchIds.size === 1 ? "1 match" : `${matchIds.size} matches`}
              </span>
            )}
            {hostSuffix && (
              <span className="topo-suffix">
                Hostnames end in <span className="mono">{hostSuffix}</span>
              </span>
            )}
            <ul className="topo-legend" aria-label="Status colours">
              <li>
                <span className="badge-dot" style={{ color: "var(--ok)" }} />
                Online
              </li>
              <li>
                <span className="badge-dot" style={{ color: "var(--warn)" }} />
                Open ticket
              </li>
              <li>
                <span className="badge-dot" style={{ color: "var(--neutral)" }} />
                Offline
              </li>
            </ul>
          </div>

          <div className={selected ? "topo-layout has-panel" : "topo-layout"}>
            <div className="stack topo-main">
              {hasTree && (
                <div className="card topo-card">
                  <div className="topo-scroll">
                    <div
                      className="topo-canvas"
                      style={{ width: topology.width, height: topology.height }}
                    >
                      <svg
                        className="topo-edges"
                        width={topology.width}
                        height={topology.height}
                        aria-hidden="true"
                      >
                        {sortedEdges.map(({ edge, kind }) => (
                          <path
                            key={`${edge.parent}-${edge.child}`}
                            d={edgePath(edge.parent, edge.child)}
                            className={`topo-edge edge-${kind}`}
                          />
                        ))}
                      </svg>
                      {topology.nodes.map(({ device, x, y }) => (
                        <NodeButton
                          key={device.id}
                          {...nodeProps(device)}
                          style={{ left: x, top: y, width: NODE_WIDTH, height: NODE_HEIGHT }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {topology.unlinked.length > 0 && (
                <section className="card" aria-labelledby="topology-unlinked">
                  <div className="card-header">
                    <div>
                      <h2 className="card-title" id="topology-unlinked">
                        Not linked yet
                      </h2>
                      <p className="card-subtitle">
                        {hasTree
                          ? 'These devices have nothing upstream or behind them. Set "Connects through" on a device to place it on the map.'
                          : 'No device has a "Connects through" setting yet. Set it on a device to place it on the map.'}
                      </p>
                    </div>
                  </div>
                  <div className="card-body topo-unlinked">
                    {topology.unlinked.map((device) => (
                      <NodeButton key={device.id} {...nodeProps(device)} />
                    ))}
                  </div>
                </section>
              )}
            </div>

            {selected && (
              <aside className="card topo-panel" aria-label={`Details for ${selected.device_name}`}>
                <div className="card-header">
                  <div className="row grow">
                    <DeviceTypeIcon type={selected.device_type} />
                    <h2 className="card-title topo-panel-title">{selected.device_name}</h2>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon btn-sm"
                    aria-label="Clear selection"
                    onClick={clearSelection}
                  >
                    <Icon name="x" />
                  </button>
                </div>
                <div className="card-body stack">
                  <dl className="meta-list">
                    <div className="meta-row">
                      <dt>Status</dt>
                      <dd>
                        <StatusBadge status={selected.status} />
                      </dd>
                    </div>
                    <div className="meta-row">
                      <dt>Hostname</dt>
                      <dd className="mono">{selected.domain_name || "—"}</dd>
                    </div>
                    <div className="meta-row">
                      <dt>IPv4 address</dt>
                      <dd className="mono">{selected.ipaddr_v4 || "—"}</dd>
                    </div>
                    <div className="meta-row">
                      <dt>Type</dt>
                      <dd>{selected.device_type ? DEVICE_TYPE_LABELS[selected.device_type] : "—"}</dd>
                    </div>
                    <div className="meta-row">
                      <dt>Location</dt>
                      <dd>{selected.location || "—"}</dd>
                    </div>
                    <div className="meta-row">
                      <dt>Assigned to</dt>
                      <dd>{selected.assigned_engineer || "Nobody"}</dd>
                    </div>
                    <div className="meta-row">
                      <dt>Connects through</dt>
                      <dd>{parentName ?? "Nothing upstream"}</dd>
                    </div>
                    <div className="meta-row">
                      <dt>Devices behind it</dt>
                      <dd>{behindDevices.length}</dd>
                    </div>
                  </dl>

                  {behindDevices.length > 0 && (
                    <ul className="topo-behind-list">
                      {behindDevices.map((device) => (
                        <li key={device.id}>
                          <button type="button" className="topo-behind-link" onClick={() => select(device.id)}>
                            {device.device_name}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="row row-wrap">
                    <Link to={`/?device=${selected.id}`} className="btn">
                      Open device
                    </Link>
                    <Link to={`/tickets/new?device=${selected.id}`} className="btn">
                      Report a problem
                    </Link>
                  </div>
                </div>
              </aside>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
