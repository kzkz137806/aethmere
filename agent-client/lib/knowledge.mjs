import crypto from "node:crypto";
import { getItem, RELATIONS, readStore, writeStore } from "./store.mjs";


export function versionOf(item) {
  return crypto.createHash("sha256").update(JSON.stringify([
    item.id, item.title, item.text, item.tags, item.updated_at,
  ])).digest("hex");
}

function reference(item) {
  return { id: item.id, version: versionOf(item) };
}

export function linkItems(root, { from, to, relation, source }) {
  if (!RELATIONS.has(relation)) throw new Error("Unknown relationship.");
  const store = readStore(root);
  const edge = {
    from: reference(getItem(root, from)), to: reference(getItem(root, to)),
    relation, source: reference(getItem(root, source)),
  };
  if (edge.from.id === edge.to.id) throw new Error("A relationship requires two different records.");
  const relations = store.relations || [];
  if (relations.some((entry) => JSON.stringify(entry) === JSON.stringify(edge))) return { created: false, edge };
  writeStore(root, { ...store, relations: [...relations, edge] });
  return { created: true, edge };
}

function currentGraph(store) {
  const versions = new Map(store.items.map((item) => [item.id, versionOf(item)]));
  const current = (ref) => versions.get(ref.id) === ref.version;
  return (store.relations || []).map((edge) => ({
    ...edge, current: current(edge.from) && current(edge.to) && current(edge.source),
  }));
}

export function relatedItems(root, id) {
  const item = getItem(root, id);
  const graph = currentGraph(readStore(root));
  const visited = new Set([item.id]);
  const edges = [];
  const seen = new Set();
  // A dependent record can itself have dependants. Stop at changed references
  // and expose them for review instead of silently reusing their old meaning.
  for (const current of visited) {
    for (const edge of graph) {
      if (seen.has(edge) || (edge.from.id !== current && edge.to.id !== current)) continue;
      seen.add(edge);
      edges.push(edge);
      if (edge.current) visited.add(edge.from.id === current ? edge.to.id : edge.from.id);
    }
  }
  return { item: reference(item), edges };
}

export function evidenceCheck(root, { id, claim, version }) {
  if (typeof claim !== "string" || !claim.trim() || claim.length > 20_000) throw new Error("Provide an exact claim to verify.");
  const store = readStore(root);
  const item = store.items.find((entry) => entry.id === String(id || "").trim().toUpperCase());
  if (!item) return { outcome: "abstained", reason: "missing_evidence" };
  const evidence = reference(item);
  if (version && version !== evidence.version) return { outcome: "abstained", reason: "stale_evidence", evidence };
  const conflicts = currentGraph(store).filter((edge) =>
    (edge.relation === "contradicts" && [edge.from.id, edge.to.id].includes(item.id))
    || (edge.relation === "supersedes" && edge.to.id === item.id));
  if (conflicts.length) {
    return { outcome: "abstained", reason: conflicts.some((edge) => !edge.current) ? "relationship_needs_review" : "conflicting_evidence", evidence, conflicts };
  }
  const quoted = claim.trim();
  const lines = item.text.split(/\r?\n/u).map((line) => line.trim());
  if (item.text !== quoted && !lines.includes(quoted)) {
    return { outcome: "abstained", reason: "claim_not_in_record", evidence };
  }
  return { outcome: "supported", basis: "exact_local_record", evidence, quote: quoted };
}
