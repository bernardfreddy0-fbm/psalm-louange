import { apiFetch } from './apiClient';

export interface Department {
  id: number;
  code: string;
  name: string;
  parent_id: number | null;
  admin_capabilities: string[];
}

/** Catalogue des capacités attribuables à un département (chants/config exclus = admin général only). */
export const CAPABILITY_CATALOG: { key: string; label: string }[] = [
  { key: 'planning_view',          label: 'Voir le planning' },
  { key: 'planning_edit',          label: 'Éditer le planning' },
  { key: 'planning_create',        label: 'Créer des dimanches' },
  { key: 'planning_delete',        label: 'Supprimer des dimanches' },
  { key: 'members_view',           label: 'Voir les membres' },
  { key: 'members_manage',         label: 'Gérer les membres' },
  { key: 'absences_manage',        label: 'Gérer les absences' },
  { key: 'exports_pdf',            label: 'Export PDF' },
  { key: 'exports_all',            label: 'Exports avancés' },
  { key: 'programme_culte_submit', label: 'Soumettre le programme' },
  { key: 'archives_view',          label: 'Voir AEFV' },
  { key: 'archives_edit',          label: 'Éditer AEFV' },
  { key: 'video_planning_edit',    label: 'Planning vidéo' },
];

export function updateCapabilities(id: number, capabilities: string[]): Promise<{ ok: boolean; capabilities: string[] }> {
  return apiFetch(`/departments/${id}/capabilities`, { method: 'PUT', json: { capabilities } });
}

// ── Console d'accès : traçabilité + santé ──────────────────────────────────────

export interface AccessExplain {
  is_admin_general: boolean;
  permissions: { key: string; sources: string[] }[];
}

export function getAccessExplain(memberId: string): Promise<AccessExplain> {
  return apiFetch<AccessExplain>(`/members/${memberId}/access-explain`);
}

export interface AnomalyFix { type: 'set_member_permissions'; user_id: string; permissions: string[]; label: string; }
export interface AccessAnomaly { type: string; subject: string; detail: string; subject_id?: string; fix?: AnomalyFix; }

export function getAccessHealth(): Promise<{ anomalies: AccessAnomaly[]; checked_at: string }> {
  return apiFetch(`/access/health`);
}

export interface AccessHistoryEntry {
  id: number;
  action: string;
  before: unknown;
  after: unknown;
  created_at: string;
  actor: string;
}

export function getAccessHistory(memberId: string): Promise<AccessHistoryEntry[]> {
  return apiFetch<AccessHistoryEntry[]>(`/access/history?user=${encodeURIComponent(memberId)}`);
}

export interface AccessMatrix {
  departments: Department[];
  people: { user_id: string; name: string; is_admin_general: boolean; depts: { id: number; level: 'membre' | 'admin' }[] }[];
}

export function getAccessMatrix(): Promise<AccessMatrix> {
  return apiFetch<AccessMatrix>('/access/matrix');
}

export function bulkAccess(body: { action: 'assign_dept' | 'remove_dept'; user_ids: string[]; department_id: number; level?: 'membre' | 'admin' }): Promise<{ ok: boolean; count: number }> {
  return apiFetch('/access/bulk', { method: 'POST', json: body });
}

export interface UserScope {
  is_admin_general: boolean;
  admin_department_ids: number[];
  member_department_ids: number[];
}

export interface DepartmentNode extends Department {
  children: DepartmentNode[];
}

export function getDepartments(): Promise<Department[]> {
  return apiFetch<Department[]>('/departments');
}

export function getMyScope(): Promise<UserScope> {
  return apiFetch<UserScope>('/departments/mine');
}

export interface DepartmentMember {
  user_id: string;
  level: 'membre' | 'admin';
  first_name: string;
  last_name: string;
  email: string;
  role: string;
}

export interface MemberDepartment {
  department_id: number;
  level: 'membre' | 'admin';
  code: string;
  name: string;
}

export function getMemberDepartments(memberId: string): Promise<MemberDepartment[]> {
  return apiFetch<MemberDepartment[]>(`/members/${memberId}/departments`);
}

export function getDepartmentMembers(departmentId: number): Promise<DepartmentMember[]> {
  return apiFetch<DepartmentMember[]>(`/departments/${departmentId}/members`);
}

export function createDepartment(body: { code: string; name: string; parent_id?: number | null }): Promise<Department> {
  return apiFetch<Department>('/departments', { method: 'POST', json: body });
}

export function updateDepartment(id: number, body: { name?: string; parent_id?: number | null }): Promise<{ ok: boolean }> {
  return apiFetch(`/departments/${id}`, { method: 'PUT', json: body });
}

export function deleteDepartment(id: number): Promise<{ ok: boolean }> {
  return apiFetch(`/departments/${id}`, { method: 'DELETE' });
}

export function assignMember(departmentId: number, user_id: string, level: 'membre' | 'admin'): Promise<{ ok: boolean }> {
  return apiFetch(`/departments/${departmentId}/members`, { method: 'POST', json: { user_id, level } });
}

export function removeMember(departmentId: number, userId: string): Promise<{ ok: boolean }> {
  return apiFetch(`/departments/${departmentId}/members/${userId}`, { method: 'DELETE' });
}

/** Construit l'arbre à partir de la liste plate. */
export function buildTree(list: Department[]): DepartmentNode[] {
  const byId = new Map<number, DepartmentNode>();
  list.forEach(d => byId.set(d.id, { ...d, children: [] }));
  const roots: DepartmentNode[] = [];
  for (const node of byId.values()) {
    if (node.parent_id != null && byId.has(node.parent_id)) {
      byId.get(node.parent_id)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}
