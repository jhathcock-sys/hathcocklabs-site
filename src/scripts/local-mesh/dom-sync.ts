/**
 * DOM element lookup and accessible UI synchronization for the Local Mesh hero.
 */

import { formatTelemetry, perimeterStatus, TOPOLOGIES } from './topologies';
import type { MeshDomRefs, MeshNodeSpec, MeshState, TopologySpec } from './types';

export function queryMeshDomRefs(root: HTMLElement): MeshDomRefs | null {
  const canvas = root.querySelector<HTMLCanvasElement>('[data-mesh-canvas]');
  const viewport = root.querySelector<HTMLElement>('[data-mesh-viewport]');
  if (!canvas || !viewport) return null;

  return {
    root,
    canvas,
    viewport,
    fallback: root.querySelector<HTMLElement>('[data-mesh-fallback]'),
    telemetryEl: root.querySelector<HTMLElement>('[data-mesh-telemetry]'),
    inspectorEl: root.querySelector<HTMLElement>('[data-mesh-inspector]'),
    inspectorNameEl: root.querySelector<HTMLElement>('[data-mesh-inspector-name]'),
    inspectorRoleEl: root.querySelector<HTMLElement>('[data-mesh-inspector-role]'),
    inspectorStatusEl: root.querySelector<HTMLElement>('[data-mesh-inspector-status]'),
    inspectorNoteEl: root.querySelector<HTMLElement>('[data-mesh-inspector-note]'),
    inspectorLinkEl: root.querySelector<HTMLAnchorElement>('[data-mesh-inspector-link]'),
    inferenceBtn: root.querySelector<HTMLButtonElement>('[data-mesh-inference]'),
    resetBtn: root.querySelector<HTMLButtonElement>('[data-mesh-reset]'),
    topologyButtons: Array.from(root.querySelectorAll<HTMLButtonElement>('[data-mesh-topology]')),
  };
}

function selectedOrDefault(spec: TopologySpec, selectedNodeId: string): MeshNodeSpec {
  return spec.nodes.find((node) => node.id === selectedNodeId) ?? spec.nodes[0];
}

export function syncTelemetry(dom: MeshDomRefs, state: MeshState): void {
  if (!dom.telemetryEl) return;
  dom.telemetryEl.textContent = formatTelemetry(TOPOLOGIES[state.topologyId], state.lastTok);
}

export function syncInspector(dom: MeshDomRefs, state: MeshState): void {
  const spec = TOPOLOGIES[state.topologyId];
  const node = selectedOrDefault(spec, state.selectedNodeId);
  if (dom.inspectorNameEl) dom.inspectorNameEl.textContent = node.label;
  if (dom.inspectorRoleEl) dom.inspectorRoleEl.textContent = node.role;
  if (dom.inspectorStatusEl) dom.inspectorStatusEl.textContent = perimeterStatus(node);
  if (dom.inspectorNoteEl) dom.inspectorNoteEl.textContent = node.note;
  if (dom.inspectorEl) {
    dom.inspectorEl.dataset.blocked = node.kind === 'cloud' ? 'true' : 'false';
  }
  if (!dom.inspectorLinkEl) return;
  if (node.kind === 'cloud') {
    dom.inspectorLinkEl.hidden = true;
    dom.inspectorLinkEl.removeAttribute('href');
    dom.inspectorLinkEl.textContent = '';
    return;
  }
  dom.inspectorLinkEl.hidden = false;
  dom.inspectorLinkEl.href = spec.destinationHref;
  dom.inspectorLinkEl.textContent = spec.destinationLabel;
}

export function syncTopologyButtons(dom: MeshDomRefs, state: MeshState): void {
  for (const btn of dom.topologyButtons) {
    const id = btn.dataset.meshTopology ?? '';
    const selected = id === state.topologyId;
    btn.setAttribute('aria-checked', selected ? 'true' : 'false');
    btn.classList.toggle('is-active', selected);
  }
}

export function syncCanvasLabel(dom: MeshDomRefs, state: MeshState): void {
  const spec = TOPOLOGIES[state.topologyId];
  const localCount = spec.nodes.filter((node) => node.kind !== 'cloud').length;
  const blockedCount = spec.nodes.filter((node) => node.kind === 'cloud').length;
  dom.canvas.setAttribute(
    'aria-label',
    `Interactive 3D Local Mesh topology showing ${spec.name} private on-premise AI with ${localCount} local nodes, zero iOS app nodes, inside an air-gapped perimeter and ${blockedCount} blocked external cloud endpoints. Drag to orbit, click a node to inspect, use [ and ] to cycle nodes, or use arrow keys.`,
  );
}
