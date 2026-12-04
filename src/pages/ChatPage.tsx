import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { getChatMessages, sendChatMessage, getFullPlanning, type ChatMessage, type Sunday } from '@/lib/api';
import { useQuery } from '@tanstack/react-query';
import {
  Send, MessageCircle, Megaphone, Music, Guitar, Mic2,
  Radio, CalendarDays, ChevronLeft, Lock, Users, Hash, Church,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { cleDate } from '@/lib/calendrierDates';

// ── Canaux de la communauté ───────────────────────────────────────────────────

interface Channel {
  id: string;
  label: string;
  description: string;
  icon: React.ElementType;
  color: string;       // bg-* class pour l'icône
  iconColor: string;   // text-* class
  readOnly?: boolean;  // seul planning_edit peut écrire
}

const CHANNELS: Channel[] = [
  {
    id: 'annonces',
    label: 'Annonces',
    description: 'Communications officielles de l\'équipe',
    icon: Megaphone,
    color: 'bg-amber-500/15',
    iconColor: 'text-amber-600 dark:text-amber-400',
    readOnly: true,
  },
  {
    id: 'general',
    label: 'Général',
    description: 'Discussion ouverte à toute l\'équipe',
    icon: MessageCircle,
    color: 'bg-primary/10',
    iconColor: 'text-primary',
  },
  {
    id: 'chants',
    label: 'Chants',
    description: 'Répertoire, tonalités et nouveautés',
    icon: Music,
    color: 'bg-emerald-500/15',
    iconColor: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    id: 'musiciens',
    label: 'Musiciens',
    description: 'Piano, batterie, guitare, basse',
    icon: Guitar,
    color: 'bg-orange-500/15',
    iconColor: 'text-orange-600 dark:text-orange-400',
  },
  {
    id: 'choristes',
    label: 'Choristes',
    description: 'Groupe des choristes et dirigeants',
    icon: Mic2,
    color: 'bg-blue-500/15',
    iconColor: 'text-blue-600 dark:text-blue-400',
  },
  {
    id: 'technique',
    label: 'Technique',
    description: 'Sonorisation, projection, vidéo',
    icon: Radio,
    color: 'bg-violet-500/15',
    iconColor: 'text-violet-600 dark:text-violet-400',
  },
  {
    id: 'planning',
    label: 'Planning',
    description: 'Organisation et coordination',
    icon: CalendarDays,
    color: 'bg-teal-500/15',
    iconColor: 'text-teal-600 dark:text-teal-400',
  },
];

// ── Helpers ───────────────────────────────────────────────────────────────────

const AVATAR_COLORS = [
  'bg-blue-500','bg-emerald-500','bg-violet-500','bg-amber-500',
  'bg-rose-500','bg-teal-500','bg-red-500','bg-indigo-500',
];

function avatarColor(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) hash = userId.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function initials(first: string, last: string) {
  return `${first[0] ?? ''}${last[0] ?? ''}`.toUpperCase();
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1);
  const isYesterday = d.toDateString() === yesterday.toDateString();
  if (isToday) return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  if (isYesterday) return 'Hier';
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

function formatDateSeparator(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1);
  const isYesterday = d.toDateString() === yesterday.toDateString();
  if (isToday) return "Aujourd'hui";
  if (isYesterday) return 'Hier';
  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}

function isSameDay(a: string, b: string): boolean {
  return new Date(a).toDateString() === new Date(b).toDateString();
}

// Clé localStorage pour le dernier timestamp vu par canal
const lastSeenKey = (ch: string) => `aef_chat_seen_${ch}`;

function getLastSeen(ch: string): string {
  return localStorage.getItem(lastSeenKey(ch)) ?? '';
}

function markSeen(ch: string, ts: string) {
  if (!ts) return;
  const prev = getLastSeen(ch);
  if (!prev || ts > prev) localStorage.setItem(lastSeenKey(ch), ts);
}

// ── ChannelSidebar ────────────────────────────────────────────────────────────

interface ChannelPreview {
  lastMessage: ChatMessage | null;
  unread: number;
}

function ChannelItem({
  ch, preview, active, onClick,
}: {
  ch: Channel;
  preview: ChannelPreview;
  active: boolean;
  onClick: () => void;
}) {
  const Icon = ch.icon;
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl transition-all text-left group ${
        active
          ? 'bg-primary/10 ring-1 ring-primary/20'
          : 'hover:bg-muted/60'
      }`}
    >
      {/* Icon */}
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${ch.color}`}>
        <Icon size={17} className={ch.iconColor} />
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-1">
          <span className={`text-sm font-semibold truncate ${active ? 'text-primary' : 'text-foreground'}`}>
            {ch.label}
          </span>
          {preview.lastMessage && (
            <span className="text-[10px] text-muted-foreground shrink-0">
              {formatTime(preview.lastMessage.created_at)}
            </span>
          )}
        </div>
        <div className="flex items-center justify-between gap-1 mt-0.5">
          {preview.lastMessage ? (
            <p className="text-xs text-muted-foreground truncate">
              <span className="font-medium">{preview.lastMessage.first_name} :</span>{' '}
              {preview.lastMessage.content}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground/60 italic truncate">{ch.description}</p>
          )}
          {preview.unread > 0 && (
            <span className="shrink-0 bg-primary text-primary-foreground text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center">
              {preview.unread > 9 ? '9+' : preview.unread}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}

// ── MessageBubble ─────────────────────────────────────────────────────────────

function MessageBubble({
  msg, isMe, showAvatar, showName,
}: {
  msg: ChatMessage;
  isMe: boolean;
  showAvatar: boolean;
  showName: boolean;
}) {
  return (
    <div className={`flex gap-2 ${isMe ? 'flex-row-reverse' : ''}`}>
      {/* Avatar */}
      <div className="shrink-0 w-8">
        {showAvatar ? (
          <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white text-[11px] font-bold ${avatarColor(msg.user_id)}`}>
            {initials(msg.first_name, msg.last_name)}
          </div>
        ) : null}
      </div>

      {/* Bubble */}
      <div className={`max-w-[72%] sm:max-w-[60%] flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
        {showName && !isMe && (
          <p className="text-[11px] font-semibold text-muted-foreground mb-0.5 px-1">
            {msg.first_name} {msg.last_name}
          </p>
        )}
        <div className={`px-3.5 py-2 rounded-2xl text-sm leading-relaxed break-words ${
          isMe
            ? 'bg-primary text-primary-foreground rounded-tr-sm'
            : 'bg-muted text-foreground rounded-tl-sm'
        }`}>
          {msg.content}
        </div>
        <p className="text-[10px] text-muted-foreground mt-1 px-1">
          {new Date(msg.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
        </p>
      </div>
    </div>
  );
}

// ── DateSeparator ─────────────────────────────────────────────────────────────

function DateSeparator({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 my-2">
      <div className="flex-1 h-px bg-border" />
      <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider whitespace-nowrap px-1">
        {label}
      </span>
      <div className="flex-1 h-px bg-border" />
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

// ── Sunday channel helpers ────────────────────────────────────────────────────

function sundayChannelId(date: string) { return `equipe_${date}`; }

function sundayChannelLabel(s: Sunday): string {
  const d = new Date(s.date + 'T00:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  const name = s.dir_first ? `${s.dir_first} ${s.dir_last ?? ''}`.trim() : 'Équipe';
  return `${d} — ${name}`;
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function ChatPage() {
  const { user, hasPermission } = useAuth();
  const canWrite = hasPermission('planning_edit');

  // Upcoming Sundays with a dirigeant assigned → auto channels
  const { data: allSundays = [] } = useQuery({
    queryKey: ['full-planning'],
    queryFn: getFullPlanning,
    staleTime: 300_000,
  });

  // `cleDate` et non `toISOString()` : après minuit, l'heure UTC est encore la
  // veille, et le canal d'un service terminé restait ouvert en tête de liste.
  const todayStr = cleDate(new Date());
  const sundayChannels: Channel[] = (allSundays as Sunday[])
    .filter(s => s.date >= todayStr && s.dir_first)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 8)
    .map(s => ({
      id: sundayChannelId(s.date),
      label: sundayChannelLabel(s),
      description: s.is_jeunesse ? 'Culte Jeunesse' : 'Culte du dimanche',
      icon: Church,
      color: s.is_jeunesse ? 'bg-purple-500/15' : 'bg-primary/10',
      iconColor: s.is_jeunesse ? 'text-purple-600 dark:text-purple-400' : 'text-primary',
    }));

  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [previews, setPreviews] = useState<Record<string, ChannelPreview>>({});
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [mobileView, setMobileView] = useState<'list' | 'chat'>('list');

  const lastTsRef = useRef<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const activeChannel = CHANNELS.find(c => c.id === activeId) ?? null;
  const isReadOnly = activeChannel?.readOnly && !canWrite;

  // ── Load messages for active channel ────────────────────────────────────────

  const loadMessages = useCallback(async (ch: string) => {
    try {
      const msgs = await getChatMessages(ch);
      setMessages(msgs);
      const lastTs = msgs.at(-1)?.created_at ?? '';
      lastTsRef.current = lastTs;
      markSeen(ch, lastTs);
      // Update preview
      setPreviews(prev => ({
        ...prev,
        [ch]: { lastMessage: msgs.at(-1) ?? null, unread: 0 },
      }));
    } catch {
      // Échec silencieux voulu : l'aperçu se rafraîchira au prochain cycle de chargement.
    }
  }, []);

  const pollNew = useCallback(async () => {
    if (!activeId || !lastTsRef.current) return;
    try {
      const newMsgs = await getChatMessages(activeId, lastTsRef.current);
      if (newMsgs.length > 0) {
        setMessages(prev => [...prev, ...newMsgs]);
        const lastTs = newMsgs.at(-1)!.created_at;
        lastTsRef.current = lastTs;
        markSeen(activeId, lastTs);
        setPreviews(prev => ({
          ...prev,
          [activeId]: { lastMessage: newMsgs.at(-1) ?? null, unread: 0 },
        }));
      }
    } catch {
      // Échec silencieux voulu : les nouveaux messages seront relus au prochain sondage.
    }
  }, [activeId]);

  // Switch channel
  useEffect(() => {
    if (!activeId) return;
    setMessages([]);
    lastTsRef.current = null;
    loadMessages(activeId);
    if (pollingRef.current) clearInterval(pollingRef.current);
    pollingRef.current = setInterval(pollNew, 20_000);
    return () => { if (pollingRef.current) clearInterval(pollingRef.current); };
  }, [activeId, loadMessages, pollNew]);

  // Auto-scroll
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // ── Load all channel previews (parallel, silent) ─────────────────────────────

  const allChannels = [...CHANNELS, ...sundayChannels];

  useEffect(() => {
    if (allChannels.length === 0) return;
    async function loadPreviews() {
      await Promise.all(
        allChannels.map(async (ch) => {
          try {
            const msgs = await getChatMessages(ch.id);
            const last = msgs.at(-1) ?? null;
            const lastSeen = getLastSeen(ch.id);
            const unread = lastSeen
              ? msgs.filter(m => m.created_at > lastSeen).length
              : msgs.length;
            setPreviews(prev => ({
              ...prev,
              [ch.id]: { lastMessage: last, unread },
            }));
          } catch {
            // Échec silencieux voulu : cet aperçu de canal sera relu au prochain cycle.
          }
        })
      );
    }
    loadPreviews();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sundayChannels.length]);

  // ── Send ─────────────────────────────────────────────────────────────────────

  const handleSend = useCallback(async () => {
    if (!activeId) return;
    const text = input.trim();
    if (!text || sending) return;
    setSending(true);
    setInput('');
    try {
      const msg = await sendChatMessage(activeId, text);
      setMessages(prev => [...prev, msg]);
      lastTsRef.current = msg.created_at;
      markSeen(activeId, msg.created_at);
      setPreviews(prev => ({
        ...prev,
        [activeId]: { lastMessage: msg, unread: 0 },
      }));
    } catch {
      setInput(text);
    } finally {
      setSending(false);
    }
    inputRef.current?.focus();
  }, [activeId, input, sending]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  // ── Build message list with date separators ──────────────────────────────────

  type RenderItem =
    | { type: 'separator'; label: string }
    | { type: 'msg'; msg: ChatMessage; isMe: boolean; showAvatar: boolean; showName: boolean };

  const renderedMessages = useMemo(() => {
    const items: RenderItem[] = [];
    messages.forEach((msg, i) => {
      const prev = messages[i - 1];
      // Date separator
      if (!prev || !isSameDay(prev.created_at, msg.created_at)) {
        items.push({ type: 'separator', label: formatDateSeparator(msg.created_at) });
      }
      const isMe = user ? String(msg.user_id) === String(user.id) : false;
      const next = messages[i + 1];
      const sameAuthorPrev = prev && prev.user_id === msg.user_id && isSameDay(prev.created_at, msg.created_at);
      const sameAuthorNext = next && next.user_id === msg.user_id && isSameDay(next.created_at, msg.created_at);
      items.push({
        type: 'msg',
        msg,
        isMe,
        showAvatar: !sameAuthorNext,
        showName: !sameAuthorPrev,
      });
    });
    return items;
  }, [messages, user]);

  // ── Open channel ──────────────────────────────────────────────────────────────

  function openChannel(id: string) {
    setActiveId(id);
    setMobileView('chat');
  }

  // ── Total unread badge ────────────────────────────────────────────────────────
  const totalUnread = Object.values(previews).reduce((acc, p) => acc + p.unread, 0);

  // ── Layout ───────────────────────────────────────────────────────────────────

  const sidebar = (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-4 pt-5 pb-4 border-b border-border shrink-0">
        <div className="flex items-center gap-2 mb-1">
          <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center">
            <Users size={14} className="text-primary" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-foreground leading-tight">Communauté AEF</h1>
            <p className="text-[10px] text-muted-foreground">Équipe Louange</p>
          </div>
          {totalUnread > 0 && (
            <span className="ml-auto bg-primary text-primary-foreground text-[10px] font-bold px-1.5 py-0.5 rounded-full">
              {totalUnread > 99 ? '99+' : totalUnread}
            </span>
          )}
        </div>
      </div>

      {/* Channel list */}
      <div className="flex-1 overflow-y-auto px-2 py-2">
        {/* Canaux permanents */}
        <div className="space-y-0.5 mb-3">
          {CHANNELS.map(ch => (
            <ChannelItem
              key={ch.id}
              ch={ch}
              preview={previews[ch.id] ?? { lastMessage: null, unread: 0 }}
              active={activeId === ch.id}
              onClick={() => openChannel(ch.id)}
            />
          ))}
        </div>

        {/* Équipes du dimanche (auto-générées) */}
        {sundayChannels.length > 0 && (
          <>
            <div className="flex items-center gap-2 px-2 py-1.5 mb-1">
              <div className="flex-1 h-px bg-border" />
              <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest whitespace-nowrap">
                Équipes du dimanche
              </span>
              <div className="flex-1 h-px bg-border" />
            </div>
            <div className="space-y-0.5">
              {sundayChannels.map(ch => (
                <ChannelItem
                  key={ch.id}
                  ch={ch}
                  preview={previews[ch.id] ?? { lastMessage: null, unread: 0 }}
                  active={activeId === ch.id}
                  onClick={() => openChannel(ch.id)}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* Footer */}
      <div className="px-4 py-3 border-t border-border shrink-0">
        <p className="text-[10px] text-muted-foreground text-center">
          {CHANNELS.length} canaux · Polling 20s
        </p>
      </div>
    </div>
  );

  const chatArea = (
    <div className="flex flex-col h-full">
      {/* Chat header */}
      {activeChannel ? (
        <div className="flex items-center gap-3 px-4 py-3 border-b border-border shrink-0 bg-card">
          {/* Mobile back button */}
          <button
            onClick={() => setMobileView('list')}
            className="lg:hidden p-1.5 -ml-1 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
          >
            <ChevronLeft size={18} />
          </button>
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${activeChannel.color}`}>
            <activeChannel.icon size={16} className={activeChannel.iconColor} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <Hash size={12} className="text-muted-foreground shrink-0" />
              <p className="text-sm font-bold text-foreground">{activeChannel.label}</p>
              {activeChannel.readOnly && (
                <span className="flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 px-1.5 py-0.5 rounded-full border border-amber-200 dark:border-amber-800/50">
                  <Lock size={9} /> Annonces
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground truncate">{activeChannel.description}</p>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-3 px-4 py-3 border-b border-border shrink-0 bg-card">
          <button
            onClick={() => setMobileView('list')}
            className="lg:hidden p-1.5 -ml-1 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
          >
            <ChevronLeft size={18} />
          </button>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-1 min-h-0">
        {!activeChannel ? (
          <div className="flex flex-col items-center justify-center h-full text-center py-16">
            <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mb-4">
              <MessageCircle size={28} className="text-primary/50" />
            </div>
            <p className="text-base font-semibold text-foreground mb-1">Sélectionnez un canal</p>
            <p className="text-sm text-muted-foreground max-w-xs">
              Choisissez un canal dans la liste pour rejoindre la conversation.
            </p>
          </div>
        ) : renderedMessages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center py-16">
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-4 ${activeChannel.color}`}>
              <activeChannel.icon size={24} className={activeChannel.iconColor} />
            </div>
            <p className="text-base font-semibold text-foreground mb-1">#{activeChannel.label}</p>
            <p className="text-sm text-muted-foreground max-w-xs">{activeChannel.description}</p>
            <p className="text-xs text-muted-foreground/60 mt-2">Aucun message encore. Soyez le premier !</p>
          </div>
        ) : (
          renderedMessages.map((item, i) => {
            if (item.type === 'separator') {
              return <DateSeparator key={`sep-${i}`} label={item.label} />;
            }
            return (
              <MessageBubble
                key={item.msg.id}
                msg={item.msg}
                isMe={item.isMe}
                showAvatar={item.showAvatar}
                showName={item.showName}
              />
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      {activeChannel && (
        isReadOnly ? (
          <div className="px-4 py-3 border-t border-border bg-muted/30 shrink-0">
            <div className="flex items-center gap-2 text-xs text-muted-foreground justify-center">
              <Lock size={12} />
              <span>Canal en lecture seule — seuls les responsables peuvent publier</span>
            </div>
          </div>
        ) : (
          <div className="px-4 py-3 border-t border-border shrink-0 bg-card">
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={1}
                placeholder={`Message #${activeChannel.label}…`}
                disabled={sending}
                className="flex-1 border border-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring bg-background text-foreground resize-none max-h-32 overflow-y-auto leading-relaxed"
                style={{ height: 'auto' }}
                onInput={e => {
                  const t = e.currentTarget;
                  t.style.height = 'auto';
                  t.style.height = `${Math.min(t.scrollHeight, 128)}px`;
                }}
              />
              <button
                onClick={handleSend}
                disabled={!input.trim() || sending}
                className="bg-primary text-primary-foreground p-2.5 rounded-xl hover:bg-primary/90 disabled:opacity-40 transition-all active:scale-95 shrink-0"
              >
                <Send size={17} />
              </button>
            </div>
            <p className="text-[10px] text-muted-foreground mt-1.5 text-center">
              Entrée pour envoyer · Shift+Entrée pour sauter une ligne
            </p>
          </div>
        )
      )}
    </div>
  );

  return (
    <div className="max-w-6xl mx-auto h-[calc(100dvh-8rem)] lg:h-[calc(100dvh-5rem)] flex rounded-2xl border border-border overflow-hidden bg-card shadow-sm">
      {/* ── Desktop: sidebar always visible ── */}
      <div className="hidden lg:flex w-72 shrink-0 border-r border-border flex-col bg-background/50">
        {sidebar}
      </div>

      {/* ── Desktop: chat area ── */}
      <div className="hidden lg:flex flex-1 flex-col min-w-0">
        {chatArea}
      </div>

      {/* ── Mobile: switch between list and chat ── */}
      <div className="flex lg:hidden flex-1 flex-col min-w-0">
        {mobileView === 'list' ? sidebar : chatArea}
      </div>
    </div>
  );
}
