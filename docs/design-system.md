# Design System — PsalmMembre
> Application de gestion de l'équipe Louange — Église AEF

---

## 1. Identité visuelle

**Nom du produit :** PsalmMembre  
**Personnalité :** Professionnel · Spirituel · Épuré · Accessible  
**Inspiration :** Linear, Vercel, Notion — UI dense et claire, pas de décoration inutile

---

## 2. Couleurs

### Palette primaire
```
Primary       hsl(224 55% 28%)   #1E3A8A   Bleu marine — actions principales
Primary Dark  hsl(224 60% 20%)   #162B6E   Hover / pressed
Primary Light hsl(224 70% 60%)   #5B87E0   Dark mode primary
Accent        hsl(224 76% 48%)   #2563EB   Liens, focus rings
```

### Palette sémantique
```
Success       hsl(152 60% 42%)   #22B365   Confirmé, validé
Warning       hsl(32 90% 50%)    #F97316   En attente, absent
Destructive   hsl(0 72% 51%)     #EF4444   Erreur, suppression
Gold          hsl(42 72% 50%)    #D4A017   Jeunesse, badges spéciaux
```

### Surfaces — Light Mode
```
Background    hsl(220 14% 96%)   #F1F3F7   Page background
Card          hsl(0 0% 100%)     #FFFFFF   Cards, panels
Muted         hsl(220 12% 94%)   #EDF0F5   Inputs, tags
Border        hsl(220 13% 91%)   #E4E8F0   Séparateurs
Foreground    hsl(220 15% 15%)   #1C2333   Texte principal
Muted-fg      hsl(220 8% 55%)    #818EA3   Texte secondaire
```

### Surfaces — Dark Mode
```
Background    hsl(222 22% 7%)    #0E1119   Page background
Card          hsl(222 20% 11%)   #161B27   Cards, panels
Muted         hsl(222 18% 15%)   #1E2535   Inputs, tags
Border        hsl(222 18% 20%)   #283045   Séparateurs
Foreground    hsl(220 20% 95%)   #EDF0F8   Texte principal
Muted-fg      hsl(220 10% 60%)   #8C96B0   Texte secondaire
```

### Sidebar
```
Sidebar BG    hsl(224 55% 28%)   #1E3A8A   Fond sidebar (light)
              hsl(222 25% 10%)   #12182B   Fond sidebar (dark)
Sidebar Text  #FFFFFF            Blanc pur
Sidebar Hover hsl(224 50% 34%)   #274BA3   Item hover
```

---

## 3. Typographie

**Font principale :** Inter (Google Fonts)  
**Fallback :** -apple-system, BlinkMacSystemFont, sans-serif  
**Anti-aliasing :** -webkit-font-smoothing: antialiased

### Échelle typographique
```
Display       32px / 700   Leading 1.2   Titres de page principaux
Heading 1     24px / 700   Leading 1.3   Titre de section
Heading 2     20px / 600   Leading 1.4   Sous-titres
Heading 3     16px / 600   Leading 1.5   Titres de card
Body Large    15px / 400   Leading 1.6   Corps principal
Body          14px / 400   Leading 1.5   Corps standard
Body Small    13px / 400   Leading 1.5   Descriptions, helpers
Caption       12px / 500   Leading 1.4   Labels, badges
Micro         10px / 600   Leading 1.3   UPPERCASE labels, tags
```

---

## 4. Spacing & Layout

### Grille
```
Sidebar width  280px (desktop) / 0px (mobile, drawer)
Content max    1280px
Content pad    24px (desktop) / 16px (mobile)
```

### Spacing scale (multiples de 4px)
```
xs   4px    Gaps internes petits
sm   8px    Padding compact
md   12px   Padding standard
lg   16px   Espacement cards
xl   24px   Sections
2xl  32px   Grandes sections
3xl  48px   Espacement page
```

### Border Radius
```
sm   6px    Inputs, chips, petits éléments
md   8px    Boutons, petites cards
lg   12px   Cards standard
xl   16px   Grandes cards, modals
2xl  20px   Hero cards
full 9999px Badges, pills, avatars
```

---

## 5. Composants

### Button
```
Primary    bg-primary text-white px-4 py-2 rounded-md text-sm font-medium
           hover: opacity-90 | focus: ring-2 ring-primary/50
Secondary  bg-card border border-border text-foreground
           hover: bg-muted
Ghost      bg-transparent text-muted-foreground
           hover: bg-muted text-foreground
Danger     bg-destructive text-white
           hover: opacity-90
Sizes: sm (h-8 px-3 text-xs) | md (h-9 px-4 text-sm) | lg (h-10 px-5 text-base)
```

### Card
```
Base       bg-card border border-border rounded-lg p-4 shadow-sm
Elevated   shadow-md
Interactive hover:shadow-md hover:border-primary/30 transition-all cursor-pointer
```

### Badge / Chip
```
Default    bg-muted text-muted-foreground text-xs px-2.5 py-0.5 rounded-full font-medium
Primary    bg-primary/10 text-primary
Success    bg-success/10 text-success
Warning    bg-warning/10 text-warning-foreground (orange)
Danger     bg-destructive/10 text-destructive
Gold       bg-gold/10 text-gold
```

### Input
```
Base       bg-background border border-input rounded-md px-3 py-2 text-sm
           focus: outline-none ring-2 ring-ring
           placeholder: text-muted-foreground
Error      border-destructive ring-destructive/50
```

### Avatar
```
sm  w-7 h-7 rounded-full text-[10px] font-bold
md  w-9 h-9 rounded-full text-sm font-bold
lg  w-12 h-12 rounded-full text-base font-bold
Gradient par rôle (choriste=blue, pianiste=orange, batteur=red, etc.)
```

### Navigation Sidebar
```
Groupe de nav  text-[10px] font-bold uppercase tracking-widest text-sidebar-muted px-3 mb-1
Nav item       flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium
               text-sidebar-foreground/80
               hover: bg-sidebar-accent text-sidebar-foreground
               active: bg-sidebar-accent text-sidebar-foreground font-semibold
Icon           w-4 h-4 shrink-0
```

### Table / Kanban
```
Table header   bg-muted/30 border-b-2 border-border text-[10px] font-semibold uppercase text-muted-foreground
Table row      border-b border-border hover:bg-muted/5
Cell           px-3 py-2.5 text-xs align-top
Sticky col     position:sticky left-0 z-10 bg-card
```

### Modal
```
Overlay    fixed inset-0 bg-black/50 z-50 flex items-start justify-center p-4
Panel      bg-card rounded-xl border border-border w-full max-w-2xl my-8 shadow-xl
Header     px-6 py-4 border-b border-border flex items-center justify-between
Body       px-6 py-5 space-y-5
Footer     px-6 py-4 border-t border-border flex justify-end gap-3
```

### Popover
```
Container  fixed z-[9999] w-56 bg-popover border border-border rounded-lg shadow-2xl
Header     px-2.5 py-1.5 border-b bg-muted/40 text-[10px] font-bold uppercase
List item  w-full flex items-center gap-2 px-2.5 py-1.5 hover:bg-muted
```

---

## 6. Iconographie

**Librairie :** Lucide React  
**Tailles standard :** 12 · 14 · 16 · 18 · 20 · 24px  
**Style :** Stroke, stroke-width 2, rounded caps  
**Couleur :** currentColor (hérite du parent)

---

## 7. États & Feedback

### Loading
```
Spinner    <Loader2 className="animate-spin" />
Skeleton   bg-muted animate-pulse rounded
```

### Empty state
```
Icon       text-muted-foreground/30 mx-auto mb-3
Title      text-muted-foreground text-sm
Action     (optionnel) bouton primary
```

### Error
```
Container  flex gap-2 text-destructive bg-destructive/10 px-3 py-2 rounded-lg text-sm
Icon       <AlertCircle size={14} />
```

---

## 8. Animations

```
Transition standard  transition-colors duration-150
Scale hover          hover:scale-105 transition-transform
Count-up             requestAnimationFrame cubic-ease-out 700ms
Progress ring        transition-[stroke-dashoffset] duration-700 ease-out
Skeleton pulse       animate-pulse
Spinner              animate-spin
```

---

## 9. Accessibilité

- Focus visible : ring-2 ring-ring sur tous les éléments interactifs
- Contraste minimum AA (4.5:1) sur tous les textes
- Aria-labels sur boutons icône-only
- Aria-hidden sur icônes décoratives
- tabIndex cohérent dans les modals
