import { useState, useEffect, useCallback } from 'react';
import { getToken } from '@/lib/apiClient';

// Service de notifications push. Non renseigné : les notifications sont
// désactivées (affichées comme non prises en charge).
const PUSH_API = ((import.meta.env.VITE_PUSH_API_URL as string | undefined) ?? '').replace(/\/$/, '');

// ── Conversion base64url → ArrayBuffer (requis par l'API Web Push) ────────────

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
  const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  return new Uint8Array(bytes.buffer) as Uint8Array<ArrayBuffer>;
}

// ── Récupère la clé VAPID publique depuis psalm-push ─────────────────────────

let vapidKeyCache: string | null = null;
async function getVapidKey(): Promise<string> {
  if (vapidKeyCache) return vapidKeyCache;
  const res = await fetch(`${PUSH_API}/vapid-public-key`);
  const { key } = await res.json();
  vapidKeyCache = key as string;
  return vapidKeyCache;
}

// ── Récupère le JWT courant ───────────────────────────────────────────────────

function getJWT(): string | null {
  return getToken();
}

// ── Types ─────────────────────────────────────────────────────────────────────

export type PermissionState = 'default' | 'granted' | 'denied' | 'unsupported';

export interface PushNotificationState {
  permission: PermissionState;
  isSubscribed: boolean;
  isLoading: boolean;
  subscribe:   () => Promise<void>;
  unsubscribe: () => Promise<void>;
}

// ── Hook ──────────────────────────────────────────────────────────────────────

export function usePushNotifications(): PushNotificationState {
  const [permission,    setPermission]    = useState<PermissionState>('default');
  const [isSubscribed,  setIsSubscribed]  = useState(false);
  const [isLoading,     setIsLoading]     = useState(false);

  // Initialisation : vérifier l'état actuel au montage
  useEffect(() => {
    if (!PUSH_API || !('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
      setPermission('unsupported');
      return;
    }
    setPermission(Notification.permission as PermissionState);
    navigator.serviceWorker.ready.then(reg =>
      reg.pushManager.getSubscription().then(sub => setIsSubscribed(!!sub))
    );
  }, []);

  // Abonnement
  const subscribe = useCallback(async () => {
    if (!PUSH_API || !('serviceWorker' in navigator)) return;
    setIsLoading(true);
    try {
      // 1. Demander la permission à l'utilisateur
      const perm = await Notification.requestPermission();
      setPermission(perm as PermissionState);
      if (perm !== 'granted') return;

      // 2. Enregistrer le Service Worker
      const reg = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
      await navigator.serviceWorker.ready;

      // 3. Récupérer la clé VAPID publique
      const vapidKey = await getVapidKey();

      // 4. Créer l'abonnement Push
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });

      const subJson = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };

      // 5. Envoyer au service psalm-push (authentifié via JWT AEF)
      const jwt = getJWT();
      if (!jwt) throw new Error('Non connecté');

      const res = await fetch(`${PUSH_API}/subscribe`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${jwt}`,
        },
        body: JSON.stringify({
          endpoint:   subJson.endpoint,
          p256dh:     subJson.keys.p256dh,
          auth:       subJson.keys.auth,
          user_agent: navigator.userAgent,
        }),
      });

      if (!res.ok) throw new Error('Erreur enregistrement abonnement');
      setIsSubscribed(true);
    } catch (err) {
      console.error('[Push] Erreur abonnement :', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Désabonnement
  const unsubscribe = useCallback(async () => {
    setIsLoading(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (!sub) { setIsSubscribed(false); return; }

      // Désabonner côté navigateur
      await sub.unsubscribe();

      // Supprimer dans psalm-push
      const jwt = getJWT();
      if (jwt) {
        await fetch(`${PUSH_API}/subscribe`, {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${jwt}`,
          },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        }).catch(() => { /* best effort */ });
      }

      setIsSubscribed(false);
    } finally {
      setIsLoading(false);
    }
  }, []);

  return { permission, isSubscribed, isLoading, subscribe, unsubscribe };
}
