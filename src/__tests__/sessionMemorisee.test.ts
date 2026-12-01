import { describe, it, expect, beforeEach } from 'vitest';
import {
  lireSessionMemorisee,
  memoriserSession,
  oublierSession,
  type StockageSession,
} from '../lib/sessionMemorisee';
import { doitRechargerApresErreurChunk, DELAI_ENTRE_RECHARGEMENTS_MS } from '../lib/rechargementChunk';

/**
 * Le clignotement au rechargement (constaté le 2026-12-01 sur psalm.a-e-f.fr) :
 * à chaque F5, écran entièrement vide le temps que `/auth/me` puis
 * `/permissions` répondent, puis squelette gris, puis la page. La session est
 * pourtant la même qu'une seconde avant.
 *
 * La session déjà connue est donc gardée pour l'onglet (`sessionStorage`) et
 * réaffichée immédiatement ; l'API la confirme en arrière-plan. Ces tests
 * verrouillent ce qui est gardé — le strict minimum, jamais un jeton ni une
 * coordonnée — et qu'une donnée abîmée ou d'un autre format ne passe jamais
 * pour une session.
 */

function stockageEnMemoire(): StockageSession & { brut: Map<string, string> } {
  const brut = new Map<string, string>();
  return {
    brut,
    getItem: (k) => brut.get(k) ?? null,
    setItem: (k, v) => { brut.set(k, v); },
    removeItem: (k) => { brut.delete(k); },
  };
}

const UTILISATEUR = {
  id: '42',
  first_name: 'Chloé',
  last_name: 'Durand',
  email: 'chloe@example.invalid',
  phone: '0600000000',
  role: 'responsable_louange',
  effective_permissions: ['planning_edit'],
  is_admin_general: false,
  admin_department_ids: [1],
  member_department_ids: [1, 2],
};
const PERMISSIONS = { planning_edit: ['responsable_louange'], config_edit: ['dev'] };

describe('session mémorisée pour le rechargement', () => {
  let stockage: ReturnType<typeof stockageEnMemoire>;
  beforeEach(() => { stockage = stockageEnMemoire(); });

  it('restitue la session gardée : utilisateur et table des droits', () => {
    memoriserSession(stockage, UTILISATEUR, PERMISSIONS);
    const s = lireSessionMemorisee(stockage);
    expect(s?.user.first_name).toBe('Chloé');
    expect(s?.user.role).toBe('responsable_louange');
    expect(s?.user.effective_permissions).toEqual(['planning_edit']);
    expect(s?.user.member_department_ids).toEqual([1, 2]);
    expect(s?.permissions).toEqual(PERMISSIONS);
  });

  it('ne garde ni l’adresse e-mail ni le téléphone', () => {
    memoriserSession(stockage, UTILISATEUR, PERMISSIONS);
    const brut = [...stockage.brut.values()].join('');
    expect(brut).not.toContain('chloe@example.invalid');
    expect(brut).not.toContain('0600000000');
    expect(lireSessionMemorisee(stockage)?.user.email).toBe('');
  });

  it('ne renvoie rien quand aucune session n’a été gardée', () => {
    expect(lireSessionMemorisee(stockage)).toBeNull();
  });

  it('oublie la session (déconnexion, session expirée)', () => {
    memoriserSession(stockage, UTILISATEUR, PERMISSIONS);
    oublierSession(stockage);
    expect(lireSessionMemorisee(stockage)).toBeNull();
  });

  it('écarte une donnée abîmée ou d’un autre format au lieu de la prendre pour une session', () => {
    const cle = (() => { memoriserSession(stockage, UTILISATEUR, PERMISSIONS); return [...stockage.brut.keys()][0]; })();
    for (const abime of ['{pas du json', '"texte"', '{}', '{"v":1,"user":{"id":42}}', '{"v":999,"user":{},"permissions":{}}',
      '{"v":1,"user":{"id":"1","first_name":"A","last_name":"B","role":"x"},"permissions":{"a":"pas-un-tableau"}}']) {
      stockage.brut.set(cle, abime);
      expect(lireSessionMemorisee(stockage), abime).toBeNull();
    }
  });

  it('ne casse pas quand le stockage est indisponible (navigation privée, stockage bloqué)', () => {
    const casse: StockageSession = {
      getItem: () => { throw new Error('bloqué'); },
      setItem: () => { throw new Error('bloqué'); },
      removeItem: () => { throw new Error('bloqué'); },
    };
    expect(() => memoriserSession(casse, UTILISATEUR, PERMISSIONS)).not.toThrow();
    expect(lireSessionMemorisee(casse)).toBeNull();
    expect(() => oublierSession(casse)).not.toThrow();
  });
});

/**
 * Le garde-fou « morceau de l'application introuvable après un déploiement »
 * rechargeait la page UNE fois… mais effaçait sa marque à chaque chargement
 * réussi de la page. Si le morceau reste introuvable (cache périmé, déploiement
 * à moitié servi), chaque chargement repart d'une marque vide : rechargement
 * en boucle, sans fin. La règle verrouillée ici : au plus un rechargement par
 * fenêtre de temps, quoi qu'il arrive entre-temps.
 */
describe('rechargement après erreur de chargement d’un morceau', () => {
  const T = 1_800_000_000_000;

  it('recharge la première fois', () => {
    expect(doitRechargerApresErreurChunk(null, T)).toBe(true);
  });

  it('ne recharge pas une seconde fois juste après — pas de boucle', () => {
    expect(doitRechargerApresErreurChunk(String(T), T + 1_000)).toBe(false);
    expect(doitRechargerApresErreurChunk(String(T), T + DELAI_ENTRE_RECHARGEMENTS_MS - 1)).toBe(false);
  });

  it('recharge de nouveau une fois le délai passé (nouveau déploiement plus tard)', () => {
    expect(doitRechargerApresErreurChunk(String(T), T + DELAI_ENTRE_RECHARGEMENTS_MS)).toBe(true);
  });

  it('traite une marque illisible comme absente', () => {
    expect(doitRechargerApresErreurChunk('1', T)).toBe(true); // ancienne marque « 1 »
    expect(doitRechargerApresErreurChunk('n’importe quoi', T)).toBe(true);
  });
});
