import { apiFetch } from '@/lib/apiClient';
import type { LiveState, ResolveResult } from '@/lib/liveResolver';

export interface PresencePerson { user_id: string; name: string; pole: string | null; present: boolean }
export interface PresenceSummary { total: number; present: number; people: PresencePerson[] }
export interface MergedChecklistItem { id: string; label: string; recurring: boolean; done: boolean; doneBy: string | null }
export interface ChecklistRow { departmentId: number; departmentName: string; label: string; items: MergedChecklistItem[] }
export interface ChecklistTemplate { departmentId: number; label: string; items: Array<{ id: string; label: string }> }
export interface DepartmentBasic { id: number; name: string }

export interface LiveServiceResponse {
  sunday_id: number;
  server_now: number;
  state: LiveState;
  sequences: unknown[];
  current: ResolveResult;
  presence: PresenceSummary;
  checklists: ChecklistRow[];
  notes: string;
}

export interface ServiceReport {
  sunday_id: number;
  started_at: number | null;
  ended_at: number | null;
  duration_sec: number | null;
  present_count: number;
  events: Array<{ type: string; at: number; payload: unknown }>;
}

export const getLiveService = (sundayId: number) =>
  apiFetch<LiveServiceResponse>(`/live/${sundayId}`);

export const startLive = (sundayId: number) =>
  apiFetch<{ ok: true; status: string; started_at: number }>(`/live/${sundayId}/start`, { method: 'POST' });

export const endLive = (sundayId: number) =>
  apiFetch<{ ok: true; status: string; ended_at: number }>(`/live/${sundayId}/end`, { method: 'POST' });

export const setLiveAnchor = (sundayId: number, elementId: string) =>
  apiFetch<{ ok: true }>(`/live/${sundayId}/anchor`, { method: 'PATCH', json: { elementId } });

export const setLiveProjection = (sundayId: number, songId: string, slideIndex?: number) =>
  apiFetch<{ ok: true }>(`/live/${sundayId}/projection`, { method: 'PATCH', json: { songId, slideIndex } });

// Pause / reprise du chrono. La reprise décale les ancres côté serveur :
// les chronos repartent exactement où ils s'étaient arrêtés.
export const pauseLive = (sundayId: number) =>
  apiFetch<{ ok: true; paused_at: number }>(`/live/${sundayId}/pause`, { method: 'POST' });

export const resumeLive = (sundayId: number) =>
  apiFetch<{ ok: true; paused_ms: number }>(`/live/${sundayId}/resume`, { method: 'POST' });

// Annule un service : retour à l'état vierge (idle), aucune trace.
export const resetLive = (sundayId: number) =>
  apiFetch<{ ok: true; status: string }>(`/live/${sundayId}/reset`, { method: 'POST' });

// ── Préparation & collaboration (Plan 3) ──
export const checkin = (sundayId: number, present: boolean) =>
  apiFetch<{ ok: true; present: boolean }>(`/live/${sundayId}/checkin`, { method: 'POST', json: { present } });

export const saveChecklist = (sundayId: number, departmentId: number, items: unknown[]) =>
  apiFetch<{ ok: true }>(`/live/${sundayId}/checklist`, { method: 'PATCH', json: { departmentId, items } });

export const saveNotes = (sundayId: number, body: string) =>
  apiFetch<{ ok: true }>(`/live/${sundayId}/notes`, { method: 'PUT', json: { body } });

// Modèles de checklist (admin général).
export const getChecklistTemplates = () =>
  apiFetch<{ departments: DepartmentBasic[]; templates: ChecklistTemplate[] }>(`/checklist-templates`);

export const saveChecklistTemplate = (departmentId: number, label: string, items: Array<{ id: string; label: string }>) =>
  apiFetch<{ ok: true }>(`/checklist-templates/${departmentId}`, { method: 'PUT', json: { label, items } });

export const getReport = (sundayId: number) =>
  apiFetch<ServiceReport>(`/live/${sundayId}/report`);

/**
 * Consigne le passage à un élément du déroulé.
 * Émis par le COCKPIT, seul point où les transitions pilotées par l'horloge sont
 * observables. Le serveur ignore un élément identique au dernier consigné, ce qui
 * rend l'appel sûr même avec plusieurs postes ouverts.
 */
export const recordElement = (sundayId: number, elementId: string, label?: string) =>
  apiFetch<{ ok: boolean; deduped?: boolean }>(`/live/${sundayId}/element`, {
    method: 'POST',
    json: { elementId, label: label ?? '' },
  });

// Layouts serveur (par utilisateur × clé d'écran).
export const getLayout = (key: string) =>
  apiFetch<{ layout: unknown[] | null }>(`/dashboard/layout/${key}`);

export const putLayout = (key: string, layout: unknown[]) =>
  apiFetch<{ ok: true }>(`/dashboard/layout/${key}`, { method: 'PUT', json: { layout } });
