import { describe, it, expect } from 'vitest';
import { parseCurrentPresentation } from '../lib/propresenter';

describe('parseCurrentPresentation', () => {
  it('lit une forme { presentation: { name }, slide_index }', () => {
    const raw = JSON.stringify({ presentation: { name: 'Tu es fidèle' }, slide_index: 3 });
    expect(parseCurrentPresentation(raw)).toEqual({ name: 'Tu es fidèle', slideIndex: 3 });
  });

  it('lit une forme plate { name, index }', () => {
    expect(parseCurrentPresentation(JSON.stringify({ name: 'Tu es fidèle', index: 0 })))
      .toEqual({ name: 'Tu es fidèle', slideIndex: 0 });
  });

  it('lit une forme imbriquée { presentation: { id: { name } } }', () => {
    const raw = JSON.stringify({ presentation: { id: { name: 'Que ma bouche' } }, slideIndex: 2 });
    expect(parseCurrentPresentation(raw)).toEqual({ name: 'Que ma bouche', slideIndex: 2 });
  });

  it('accepte un objet déjà désérialisé', () => {
    expect(parseCurrentPresentation({ name: 'Hosanna' })).toEqual({ name: 'Hosanna', slideIndex: null });
  });

  it('slideIndex absent → null (le nom seul suffit au résolveur)', () => {
    expect(parseCurrentPresentation(JSON.stringify({ name: 'Hosanna' })))
      .toEqual({ name: 'Hosanna', slideIndex: null });
  });

  it('ignore un slideIndex non numérique', () => {
    expect(parseCurrentPresentation(JSON.stringify({ name: 'Hosanna', slide_index: 'x' })))
      .toEqual({ name: 'Hosanna', slideIndex: null });
  });

  it('retourne null quand rien n’est projeté (corps vide)', () => {
    expect(parseCurrentPresentation('')).toBeNull();
    expect(parseCurrentPresentation('{}')).toBeNull();
    expect(parseCurrentPresentation(null)).toBeNull();
  });

  it('retourne null sur JSON invalide plutôt que de lever', () => {
    expect(parseCurrentPresentation('<html>404</html>')).toBeNull();
  });

  it('ignore un nom vide ou blanc', () => {
    expect(parseCurrentPresentation(JSON.stringify({ name: '   ' }))).toBeNull();
  });
});

// ── Payloads RÉELS capturés en régie le 2026-07-19 (ProPresenter 21.4) ──────────
// Ancrent le parseur dans la vérité du terrain plutôt que dans des formes supposées.
import activeDiffuse from './fixtures/pp-active-diffuse.json';
import activeNull from './fixtures/pp-active-null.json';
import focused from './fixtures/pp-focused.json';

describe('parseCurrentPresentation — payloads réels ProPresenter 21.4', () => {
  it('/v1/presentation/active pendant une DIFFUSION → lit presentation.id.name', () => {
    expect(parseCurrentPresentation(activeDiffuse)).toEqual({
      name: 'Qui me relève dans mes chutes _',
      slideIndex: null,
    });
  });

  it('/v1/presentation/active quand RIEN n’est diffusé → null (presentation: null)', () => {
    // Cas piégeux : `presentation` vaut null, pas {} — ne doit pas lever.
    expect(parseCurrentPresentation(activeNull)).toBeNull();
  });

  it('/v1/presentation/focused → forme plate {uuid,name,index}', () => {
    expect(parseCurrentPresentation(focused)?.name).toBe('Esaïe 40_29-31 (LSG)');
  });

  it('canonicalise en NFC : ProPresenter émet du DÉCOMPOSÉ', () => {
    // Le fixture réel contient « Esaïe » en NFD (i + U+0308). Sans canonicalisation,
    // il comparerait inégal à la même chaîne écrite normalement — piège vécu.
    const brut = (focused as { name: string }).name;
    expect(brut.normalize('NFC')).not.toBe(brut);          // la source EST décomposée
    const nom = parseCurrentPresentation(focused)!.name;
    expect(nom.normalize('NFC')).toBe(nom);                 // la sortie est canonique
  });
});
