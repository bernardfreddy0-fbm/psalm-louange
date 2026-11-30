import type { VideoMeta, VideoStatus, SetlistEntry, Checklist } from './archivesMeta';

/**
 * Champs éditables de la fiche vidéo tels que tenus par le formulaire
 * de `ArchivesVideoPage`. Les chaînes vides représentent l'absence de valeur.
 */
export interface VideoFormFields {
  preacher:   string;
  theme:      string;
  tags:       string[];
  setlist:    SetlistEntry[];
  notes:      string;
  status:     VideoStatus;
  assignedTo: string | null;
  filmedBy:   string | null;
  checklist:  Checklist;
}

/** Part « éditable » d'une VideoMeta (sans les champs gérés côté serveur). */
export type EditableVideoMeta = Pick<
  VideoMeta,
  'preacher' | 'theme' | 'tags' | 'setlist' | 'notes' | 'status' | 'assigned_to' | 'filmed_by' | 'checklist'
>;

/**
 * Construit la part éditable d'une VideoMeta depuis l'état du formulaire.
 * Les chaînes vides (preacher / theme / notes) deviennent `null`.
 */
export function buildVideoMeta(fields: VideoFormFields): EditableVideoMeta {
  return {
    preacher:    fields.preacher || null,
    theme:       fields.theme    || null,
    tags:        fields.tags,
    setlist:     fields.setlist,
    notes:       fields.notes    || null,
    status:      fields.status,
    assigned_to: fields.assignedTo,
    filmed_by:   fields.filmedBy,
    checklist:   fields.checklist,
  };
}
