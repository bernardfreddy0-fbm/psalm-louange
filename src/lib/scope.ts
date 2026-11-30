// ── Périmètre départemental (modèle app unique) ───────────────────────────────
// Un admin général voit tout ; un admin de département ne voit/gère que les
// membres rattachés à son (ses) département(s) — admin_department_ids est déjà
// étendu aux sous-départements côté backend.

import type { User, Member } from './api';

/** L'utilisateur est-il restreint à un périmètre départemental ? (admin de département, pas admin général) */
export function isDepartmentScoped(user: User | null | undefined): boolean {
  if (!user) return false;
  if (user.is_admin_general) return false;
  return (user.admin_department_ids?.length ?? 0) > 0;
}

/** Un membre appartient-il au périmètre de l'utilisateur ? (toujours vrai hors périmètre restreint) */
export function memberInScope(user: User | null | undefined, member: Member): boolean {
  if (!isDepartmentScoped(user)) return true;
  if (member.id === user!.id) return true; // l'admin se voit toujours lui-même
  const scope = user!.admin_department_ids ?? [];
  const depts = member.department_ids ?? [];
  return depts.some((d) => scope.includes(d));
}

/** Filtre une liste de membres au périmètre de l'utilisateur. */
export function filterMembersToScope<T extends Member>(user: User | null | undefined, members: T[]): T[] {
  if (!isDepartmentScoped(user)) return members;
  // Fail-open : si l'API ne fournit encore aucun rattachement (backend pas déployé,
  // données non backfillées), ne pas vider la vue — on préfère tout montrer.
  const hasDeptData = members.some((m) => (m.department_ids?.length ?? 0) > 0);
  if (!hasDeptData) return members;
  return members.filter((m) => memberInScope(user, m));
}
