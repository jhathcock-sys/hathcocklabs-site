import rawData from '../data/engineering.json';

export interface ProofStripMetric {
  id: string;
  metric: string;
  measured: string;
  label: string;
  detail: string;
}

export type TopologyNodeId = 'overview' | 'silicon' | 'airgap' | 'edge' | 'field';

export interface TopologyNode {
  id: TopologyNodeId;
  code: string;
  label: string;
  subtitle: string;
  egressPolicy: string;
  latencySpec: string;
  throughputSpec: string;
  verificationSpec: string;
  details: string;
}

export interface ExplodedLayerSpec {
  label: string;
  value: string;
}

export interface ExplodedLayer {
  index: number;
  id: string;
  label: string;
  shortLabel: string;
  summary: string;
  mechanics: string[];
  specs: ExplodedLayerSpec[];
}

export interface EngineeringStandard {
  id: string;
  code: string;
  title: string;
  summary: string;
  proofPoints: string[];
}

export interface AnonymizedProofMetric {
  label: string;
  value: string;
}

export interface AnonymizedProof {
  kicker: string;
  title: string;
  summary: string;
  metrics: AnonymizedProofMetric[];
  highlights: string[];
  note: string;
}

export interface EngagementTier {
  id: string;
  code: string;
  title: string;
  timeline: string;
  model: string;
  summary: string;
  deliverables: string[];
  topicSlug: string;
}

export interface EngineeringDataset {
  headlineProofStrip: ProofStripMetric[];
  topologyNodes: TopologyNode[];
  explodedLayers: ExplodedLayer[];
  engineeringStandards: EngineeringStandard[];
  anonymizedProof: AnonymizedProof;
  engagementTiers: EngagementTier[];
}

export const engineeringData: EngineeringDataset = rawData as EngineeringDataset;

export const headlineProofStrip: ProofStripMetric[] = engineeringData.headlineProofStrip;
export const topologyNodes: TopologyNode[] = engineeringData.topologyNodes;
export const explodedLayers: ExplodedLayer[] = engineeringData.explodedLayers;
export const engineeringStandards: EngineeringStandard[] = engineeringData.engineeringStandards;
export const anonymizedProof: AnonymizedProof = engineeringData.anonymizedProof;
export const engagementTiers: EngagementTier[] = engineeringData.engagementTiers;

export function getTopologyNode(id: TopologyNodeId): TopologyNode {
  return topologyNodes.find((node) => node.id === id) ?? topologyNodes[0];
}

export function getExplodedLayer(idOrIndex: string | number): ExplodedLayer {
  if (typeof idOrIndex === 'number') {
    return explodedLayers.find((layer) => layer.index === idOrIndex) ?? explodedLayers[0];
  }
  return explodedLayers.find((layer) => layer.id === idOrIndex) ?? explodedLayers[0];
}
