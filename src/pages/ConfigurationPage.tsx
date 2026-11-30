import { useState } from 'react';
import { Church, Bell, Link2, Shield, Wrench, Palette } from 'lucide-react';
import ConfigApparence from '@/components/config/ConfigApparence';
import ConfigGeneral from '@/components/config/ConfigGeneral';
import ConfigNotifications from '@/components/config/ConfigNotifications';
import ConfigIntegrations from '@/components/config/ConfigIntegrations';

type ModuleId = 'general' | 'apparence' | 'notifications' | 'integrations' | 'security' | 'maintenance';

interface Module {
  id: ModuleId;
  label: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
}

const modules: Module[] = [
  { id: 'general',        label: 'Général',       desc: 'Informations de l\'église, horaires, langue', icon: Church },
  { id: 'apparence',      label: 'Apparence',     desc: 'Thème visuel de toute la plateforme',        icon: Palette },
  { id: 'notifications',  label: 'Notifications', desc: 'Email SMTP, Push, SMS',                       icon: Bell },
  { id: 'integrations',   label: 'Intégrations',  desc: 'Google Calendar, Spotify, Backups',          icon: Link2 },
  { id: 'security',       label: 'Sécurité',      desc: 'Sessions, mots de passe, audit',             icon: Shield },
  { id: 'maintenance',    label: 'Maintenance',   desc: 'Stats, backups, cache',                      icon: Wrench },
];

function AdvancedPlaceholder({ label }: { label: string }) {
  return (
    <div className="bg-card border border-dashed border-border rounded-lg p-8 text-center">
      <p className="text-sm font-medium text-foreground">{label} — module avancé</p>
      <p className="text-xs text-muted-foreground mt-1.5 max-w-md mx-auto">
        Cette section (réservée au développeur) sera intégrée dans une prochaine étape de la fusion des applications.
      </p>
    </div>
  );
}

export default function ConfigurationPage() {
  const [active, setActive] = useState<ModuleId>('general');

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-lg font-bold text-foreground">⚙️ Configuration</h1>
        <p className="text-xs text-muted-foreground mt-0.5">Paramètres de l'organisation</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-5 overflow-x-auto pb-1">
        {modules.map(m => (
          <button
            key={m.id}
            onClick={() => setActive(m.id)}
            title={m.desc}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              active === m.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-muted'
            }`}
          >
            <m.icon className="w-3.5 h-3.5" /> {m.label}
          </button>
        ))}
      </div>

      {/* Content */}
      {active === 'general' && <ConfigGeneral />}
      {active === 'apparence' && <ConfigApparence />}
      {active === 'notifications' && <ConfigNotifications />}
      {active === 'integrations' && <ConfigIntegrations />}
      {active === 'security' && <AdvancedPlaceholder label="Sécurité" />}
      {active === 'maintenance' && <AdvancedPlaceholder label="Maintenance" />}
    </div>
  );
}
