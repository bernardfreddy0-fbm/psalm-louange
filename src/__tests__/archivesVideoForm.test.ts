import { describe, it, expect } from 'vitest';
import { buildVideoMeta, type VideoFormFields } from '../lib/archivesVideoForm';
import { DEFAULT_CHECKLIST } from '../lib/archivesMeta';

const baseFields: VideoFormFields = {
  preacher:   '',
  theme:      '',
  tags:       [],
  setlist:    [],
  notes:      '',
  status:     'brut',
  assignedTo: null,
  filmedBy:   null,
  checklist:  { ...DEFAULT_CHECKLIST },
};

describe('buildVideoMeta', () => {
  it('convertit les chaînes vides de preacher/theme/notes en null', () => {
    const meta = buildVideoMeta(baseFields);
    expect(meta.preacher).toBeNull();
    expect(meta.theme).toBeNull();
    expect(meta.notes).toBeNull();
  });

  it('conserve les valeurs texte non vides', () => {
    const meta = buildVideoMeta({
      ...baseFields,
      preacher: 'Pasteur Jean',
      theme:    'La grâce',
      notes:    'À revoir',
    });
    expect(meta.preacher).toBe('Pasteur Jean');
    expect(meta.theme).toBe('La grâce');
    expect(meta.notes).toBe('À revoir');
  });

  it('mappe assignedTo/filmedBy vers assigned_to/filmed_by', () => {
    const meta = buildVideoMeta({ ...baseFields, assignedTo: 'u1', filmedBy: 'u2' });
    expect(meta.assigned_to).toBe('u1');
    expect(meta.filmed_by).toBe('u2');
  });

  it('passe tags, setlist, status et checklist tels quels', () => {
    const tags = ['culte', 'aef'];
    const setlist = [{ time: '00:00', title: 'Accueil' }];
    const checklist = { ...DEFAULT_CHECKLIST, montage: true };
    const meta = buildVideoMeta({
      ...baseFields, tags, setlist, status: 'montage', checklist,
    });
    expect(meta.tags).toEqual(tags);
    expect(meta.setlist).toEqual(setlist);
    expect(meta.status).toBe('montage');
    expect(meta.checklist).toEqual(checklist);
  });

  it("n'expose que la part éditable (pas video_id/sunday_id/updated_at…)", () => {
    const meta = buildVideoMeta(baseFields);
    expect(Object.keys(meta).sort()).toEqual([
      'assigned_to', 'checklist', 'filmed_by', 'notes',
      'preacher', 'setlist', 'status', 'tags', 'theme',
    ]);
  });
});
