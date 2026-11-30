import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString('fr-FR', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export function formatDateShort(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export const ROLE_LABELS: Record<string, string> = {
  conducteur_louange: 'Conducteur de louange',
  responsable_louange: 'Responsable louange',
  responsable_technique: 'Responsable technique',
  pasteur: 'Pasteur',
  choriste: 'Choriste',
  pianiste: 'Pianiste',
  batteur: 'Batteur',
  guitariste_electrique: 'Guitariste électrique',
  guitariste_acoustique: 'Guitariste acoustique',
  bassiste: 'Bassiste',
  sonorisateur: 'Sonorisateur',
  projectionniste: 'Projectionniste',
  videaste: 'Vidéaste',
  dev: 'Développeur',
};

export function getRoleLabel(role: string): string {
  const roles = role.split(',').map(r => ROLE_LABELS[r.trim()] || r.trim());
  return roles[0] || role;
}

export function hasRole(userRole: string, roles: string[]): boolean {
  const userRoles = userRole.split(',').map(r => r.trim());
  return roles.some(r => userRoles.includes(r));
}

export function isResponsable(role: string): boolean {
  return hasRole(role, ['conducteur_louange', 'responsable_louange', 'responsable_technique', 'pasteur', 'dev']);
}
