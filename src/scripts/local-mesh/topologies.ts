/**
 * Topology registry, seeding, narrow-viewport labels, and telemetry formatters.
 */

import { RACK_TOPOLOGY } from './topology-rack';
import { SINGLE_TOPOLOGY, TEAM_TOPOLOGY } from './topology-specs';
import type { AnimatedNodeState, MeshNodeSpec, TopologyId, TopologySpec } from './types';

export const TOPOLOGIES: Record<TopologyId, TopologySpec> = {
  single: SINGLE_TOPOLOGY,
  team: TEAM_TOPOLOGY,
  rack: RACK_TOPOLOGY,
};

export const NARROW_LABELS: Record<string, string> = {
  'OLLAMA CORE': 'OLLAMA',
  'N8N FLOWS': 'N8N',
  WORKSTATION: 'MAC',
  'LOCAL VAULT': 'VAULT',
  'PUBLIC CLOUD': 'CLOUD',
  'WAN TELEMETRY': 'WAN',
  'CORE ALPHA': 'ALPHA',
  'CORE BETA': 'BETA',
  'MESH ROUTER': 'ROUTER',
  'N8N HOST': 'N8N',
  'ENG STUDIO': 'ENG',
  'OPS DESK': 'OPS',
  'SHARED VAULT': 'VAULT',
  'SAAS MODEL': 'SAAS',
  '4U GPU RACK': 'RACK',
  'MESH SWITCH': 'SWITCH',
  'CLINICAL LAB': 'LAB',
  'ENG POD': 'ENG',
  'LEGAL / FIN': 'LEGAL',
};

export function distForTopology(id: TopologyId): number {
  if (id === 'rack') return 14.1;
  if (id === 'single') return 11.1;
  return 12.0;
}

export function isTopologyId(value: string): value is TopologyId {
  return value === 'single' || value === 'team' || value === 'rack';
}

export function seedNodes(topologyId: TopologyId): Map<string, AnimatedNodeState> {
  const nodes = new Map<string, AnimatedNodeState>();
  for (const node of TOPOLOGIES[topologyId].nodes) {
    nodes.set(node.id, {
      id: node.id,
      spec: node,
      x: node.pos[0],
      y: node.pos[1],
      z: node.pos[2],
      sx: node.size[0],
      sy: node.size[1],
      sz: node.size[2],
      alpha: 1,
      active: true,
    });
  }
  return nodes;
}

export function formatTelemetry(spec: TopologySpec, tokPerSec: number): string {
  const latencyBit = spec.referenceLatency ? ` · ${spec.referenceLatency}` : '';
  return `Reference profile · ${spec.name} · 0 B outbound · ${spec.vramLabel} VRAM · ${spec.contextLabel} · ${tokPerSec} tok/s${latencyBit}`;
}

export function perimeterStatus(node: MeshNodeSpec): string {
  return node.kind === 'cloud' ? 'Blocked outside 0 B Egress perimeter' : 'Inside 0 B Egress perimeter';
}
