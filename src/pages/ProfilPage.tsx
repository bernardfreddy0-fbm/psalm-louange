import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/components/ui/toast';
import { useTheme } from '@/contexts/ThemeContext';
import { getProfile, updateProfile, changePassword, type User } from '@/lib/api';
import { getRoleLabel } from '@/lib/utils';
import { User as UserIcon, Mail, Phone, Save, CheckCircle, Shield, Palette, Bell, BellOff, BellRing, Lock } from 'lucide-react';
import { usePushNotifications } from '@/hooks/usePushNotifications';

function getAvatarColor(name: string) {
  const colors = ['bg-blue-500', 'bg-emerald-500', 'bg-violet-500', 'bg-amber-500', 'bg-rose-500'];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
}

const SIDEBAR_COLORS = [
  { value: '#1e3a6e', label: 'Bleu AEF' },
  { value: '#1a3a1a', label: 'Vert forêt' },
  { value: '#3a1a3a', label: 'Violet' },
  { value: '#3a2a1a', label: 'Brun' },
  { value: '#1a2a3a', label: 'Marine' },
  { value: '#2a1a1a', label: 'Bordeaux' },
];

export default function ProfilPage() {
  const queryClient = useQueryClient();
  const [saved, setSaved] = useState(false);
  const { prefs, updatePrefs, savePrefsToServer } = useTheme();
  const push = usePushNotifications();

  const { data: profile, isLoading } = useQuery({
    queryKey: ['profile'],
    queryFn: getProfile,
  });

  const [form, setForm] = useState<Partial<User>>({});

  // Changement de mot de passe
  const [pwForm, setPwForm] = useState({ current: '', next: '', confirm: '' });
  const [pwStatus, setPwStatus] = useState<'idle' | 'loading' | 'ok' | 'error'>('idle');
  const [pwError, setPwError] = useState('');

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwForm.next.length < 8) { setPwError('8 caractères minimum'); return; }
    if (pwForm.next !== pwForm.confirm) { setPwError('Les mots de passe ne correspondent pas'); return; }
    setPwStatus('loading'); setPwError('');
    try {
      await changePassword(pwForm.current, pwForm.next);
      setPwStatus('ok');
      setPwForm({ current: '', next: '', confirm: '' });
      setTimeout(() => setPwStatus('idle'), 3000);
    } catch (err) {
      setPwError((err as Error).message || 'Erreur');
      setPwStatus('error');
    }
  };

  const { mutate: save, isPending } = useMutation({
    mutationFn: updateProfile,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    },
    onError: (err: Error) => toast.error('Erreur de sauvegarde', err.message),
  });

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-card rounded-xl h-48 border border-border animate-pulse" />
        <div className="lg:col-span-2 bg-card rounded-xl h-96 border border-border animate-pulse" />
      </div>
    );
  }

  if (!profile) return null;

  const merged = { ...profile, ...form };
  const fullName = `${profile.first_name} ${profile.last_name ?? ''}`.trim();
  const initials = `${profile.first_name[0] ?? ''}${profile.last_name?.[0] ?? ''}`.toUpperCase();
  const avatarColor = getAvatarColor(fullName);

  const inputClass = "w-full px-3 py-2.5 border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-ring bg-background text-foreground transition-colors";
  const labelClass = "block text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1.5";

  return (
    <div className="max-w-7xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-foreground">Mon profil</h1>
        <p className="text-muted-foreground text-sm mt-1">Gérez vos informations personnelles et préférences</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* ── Left column ── */}
        <div className="space-y-4">
          {/* Avatar card */}
          <div className="bg-card border border-border rounded-xl shadow-sm p-6 text-center">
            <div className={`w-20 h-20 rounded-full ${avatarColor} flex items-center justify-center font-bold text-2xl text-white mx-auto mb-4`}>
              {initials}
            </div>
            <p className="text-lg font-bold text-foreground">{fullName}</p>
            <p className="text-sm text-muted-foreground mt-0.5">{getRoleLabel(profile.role)}</p>
            <p className="text-xs text-muted-foreground mt-1">{profile.email}</p>
          </div>

          {/* Role badge */}
          <div className="bg-card border border-border rounded-xl shadow-sm p-5">
            <div className="flex items-center gap-2 mb-3">
              <Shield size={15} className="text-primary" />
              <h2 className="font-semibold text-foreground text-sm">Rôle dans l'équipe</h2>
            </div>
            <span className="inline-flex items-center px-3 py-1.5 rounded-lg bg-primary/10 text-primary text-sm font-medium">
              {getRoleLabel(profile.role)}
            </span>
            <p className="text-xs text-muted-foreground mt-3">Pour modifier votre rôle, contactez un responsable.</p>
          </div>

          {/* Appearance */}
          <div className="bg-card border border-border rounded-xl shadow-sm p-5">
            <div className="flex items-center gap-2 mb-4">
              <Palette size={15} className="text-primary" />
              <h2 className="font-semibold text-foreground text-sm">Apparence</h2>
            </div>

            <div className="mb-4">
              <p className={labelClass}>Thème</p>
              <div className="flex gap-2">
                {(['light', 'dark', 'system'] as const).map(mode => (
                  <button
                    key={mode}
                    onClick={() => { updatePrefs({ mode }); savePrefsToServer({ mode }); }}
                    className={`flex-1 py-2 rounded-lg text-xs font-medium border transition-colors ${
                      prefs.mode === mode
                        ? 'bg-primary text-primary-foreground border-transparent'
                        : 'bg-background text-muted-foreground border-border hover:border-primary hover:text-foreground'
                    }`}
                  >
                    {mode === 'light' ? '☀ Clair' : mode === 'dark' ? '☾ Sombre' : '⊙ Auto'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className={labelClass}>Couleur de la sidebar</p>
              <div className="flex gap-2 flex-wrap items-center">
                {/* « Automatique » enregistre `null` : la barre suit alors le
                    thème posé par l'administrateur pour toute l'église. C'est
                    l'état par défaut, et le moyen d'y revenir après un choix. */}
                <button
                  onClick={() => { updatePrefs({ sidebarColor: null }); savePrefsToServer({ sidebarColor: null }); }}
                  title="Automatique — suivre le thème de l'église"
                  aria-pressed={prefs.sidebarColor === null}
                  className={`h-8 px-3 rounded-full text-[11px] font-medium border transition-all ${
                    prefs.sidebarColor === null
                      ? 'ring-2 ring-primary border-transparent bg-primary/10 text-foreground'
                      : 'border-border text-muted-foreground hover:text-foreground hover:border-primary/40'
                  }`}
                >
                  Automatique
                </button>
                {SIDEBAR_COLORS.map(c => (
                  <button
                    key={c.value}
                    onClick={() => { updatePrefs({ sidebarColor: c.value }); savePrefsToServer({ sidebarColor: c.value }); }}
                    title={c.label}
                    aria-label={`Couleur ${c.label}`}
                    aria-pressed={prefs.sidebarColor === c.value}
                    className={`w-8 h-8 rounded-full ring-offset-2 ring-offset-card transition-all ${
                      prefs.sidebarColor === c.value ? 'ring-2 ring-primary' : 'ring-1 ring-transparent hover:ring-border'
                    }`}
                    style={{ backgroundColor: c.value }}
                  />
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground mt-2">
                Sur « Automatique », la barre prend les couleurs du thème de l'église.
              </p>
            </div>
          </div>
        </div>

        {/* ── Right column ── */}
        <div className="lg:col-span-2 space-y-5">
          {/* Edit form */}
          <div className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-border">
              <h2 className="font-semibold text-foreground">Informations personnelles</h2>
              <p className="text-xs text-muted-foreground mt-0.5">Modifiez vos informations de contact</p>
            </div>
            <div className="p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>
                    <span className="flex items-center gap-1.5"><UserIcon size={12} /> Prénom</span>
                  </label>
                  <input
                    type="text"
                    value={merged.first_name ?? ''}
                    onChange={e => setForm(f => ({ ...f, first_name: e.target.value }))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>
                    <span className="flex items-center gap-1.5"><UserIcon size={12} /> Nom</span>
                  </label>
                  <input
                    type="text"
                    value={merged.last_name ?? ''}
                    onChange={e => setForm(f => ({ ...f, last_name: e.target.value }))}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className={labelClass}>
                  <span className="flex items-center gap-1.5"><Mail size={12} /> Adresse email</span>
                </label>
                <input
                  type="email"
                  value={merged.email ?? ''}
                  readOnly
                  tabIndex={-1}
                  className={`${inputClass} cursor-not-allowed opacity-60 select-all`}
                  title="L'email ne peut pas être modifié ici. Contactez un responsable."
                />
                <p className="text-[10px] text-muted-foreground mt-1">
                  Pour modifier votre email, contactez un responsable.
                </p>
              </div>

              <div>
                <label className={labelClass}>
                  <span className="flex items-center gap-1.5"><Phone size={12} /> Téléphone</span>
                </label>
                <input
                  type="tel"
                  value={merged.phone ?? ''}
                  onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
                  className={inputClass}
                  placeholder="+33 6 00 00 00 00"
                />
              </div>

              <div className="pt-1 flex items-center gap-3">
                {saved ? (
                  <div className="flex items-center gap-2 text-green-600 dark:text-green-400 text-sm font-medium">
                    <CheckCircle size={16} />
                    Modifications enregistrées
                  </div>
                ) : (
                  <button
                    onClick={() => save(form)}
                    disabled={isPending || Object.keys(form).length === 0}
                    className="flex items-center gap-2 bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground font-medium px-6 py-2.5 rounded-lg text-sm transition-colors"
                  >
                    <Save size={15} />
                    {isPending ? 'Enregistrement...' : 'Enregistrer les modifications'}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Notifications push */}
          <div className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-border flex items-center gap-2">
              <BellRing size={15} className="text-primary" />
              <div>
                <h2 className="font-semibold text-foreground">Notifications</h2>
                <p className="text-xs text-muted-foreground mt-0.5">Recevez des alertes pour les nouvelles assignations</p>
              </div>
            </div>
            <div className="px-6 py-5">
              {push.permission === 'unsupported' ? (
                <div className="flex items-center gap-3 text-sm text-muted-foreground">
                  <BellOff size={16} className="shrink-0" />
                  <span>Les notifications ne sont pas disponibles sur ce navigateur.</span>
                </div>
              ) : push.permission === 'denied' ? (
                <div className="flex items-start gap-3 p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 rounded-lg">
                  <BellOff size={16} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-amber-800 dark:text-amber-300">Notifications bloquées</p>
                    <p className="text-xs text-amber-700 dark:text-amber-400 mt-0.5">
                      Pour les activer, modifiez les permissions de ce site dans les réglages de votre navigateur.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    {push.isSubscribed ? (
                      <Bell size={16} className="text-emerald-500 shrink-0" />
                    ) : (
                      <Bell size={16} className="text-muted-foreground shrink-0" />
                    )}
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        {push.isSubscribed ? 'Notifications activées' : 'Notifications désactivées'}
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {push.isSubscribed
                          ? 'Vous recevez les alertes planning sur cet appareil.'
                          : 'Activez pour recevoir les alertes de planning.'}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={push.isSubscribed ? push.unsubscribe : push.subscribe}
                    disabled={push.isLoading}
                    className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-60 ${
                      push.isSubscribed
                        ? 'bg-muted text-muted-foreground hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30 dark:hover:text-red-400'
                        : 'bg-primary text-primary-foreground hover:opacity-90'
                    }`}
                  >
                    {push.isLoading ? '…' : push.isSubscribed ? 'Désactiver' : 'Activer'}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Changement de mot de passe */}
          <div className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-border flex items-center gap-2">
              <Lock className="w-4 h-4 text-muted-foreground" />
              <h2 className="font-semibold text-foreground">Changer le mot de passe</h2>
            </div>
            <form onSubmit={handlePasswordChange} className="px-6 py-5 space-y-4">
              {(['current', 'next', 'confirm'] as const).map((field) => (
                <div key={field}>
                  <label className="block text-sm text-muted-foreground mb-1">
                    {field === 'current' ? 'Mot de passe actuel' : field === 'next' ? 'Nouveau mot de passe' : 'Confirmer le nouveau'}
                  </label>
                  <input
                    type="password"
                    value={pwForm[field]}
                    onChange={e => setPwForm(f => ({ ...f, [field]: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
                    required
                    minLength={field === 'next' ? 8 : 1}
                  />
                </div>
              ))}
              {pwError && <p className="text-sm text-destructive">{pwError}</p>}
              {pwStatus === 'ok' && <p className="text-sm text-green-600 dark:text-green-400 flex items-center gap-1"><CheckCircle className="w-4 h-4" /> Mot de passe modifié</p>}
              <button
                type="submit"
                disabled={pwStatus === 'loading'}
                className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:opacity-90 disabled:opacity-60 transition-opacity"
              >
                <Save className="w-4 h-4" />
                {pwStatus === 'loading' ? 'Enregistrement…' : 'Changer le mot de passe'}
              </button>
            </form>
          </div>

          {/* Account info */}
          <div className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-border">
              <h2 className="font-semibold text-foreground">Informations du compte</h2>
            </div>
            <div className="divide-y divide-border">
              {[
                { label: 'Identifiant', value: profile.id || '—' },
                { label: 'Email', value: profile.email || '—' },
                { label: 'Rôle', value: getRoleLabel(profile.role) },
              ].map(row => (
                <div key={row.label} className="flex items-center justify-between px-6 py-3.5">
                  <span className="text-sm text-muted-foreground">{row.label}</span>
                  <span className="text-sm font-medium text-foreground">{row.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
