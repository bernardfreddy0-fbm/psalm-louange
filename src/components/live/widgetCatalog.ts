import type { FC } from 'react';
import type { UseLiveService } from '@/hooks/useLiveService';

/** Props reçues par tout widget live. */
export interface LiveWidgetProps {
  live: UseLiveService;
  sundayId: number;
  canPilot: boolean;
}

export interface WidgetLayout { w: number; h: number; minW?: number; minH?: number }

export interface WidgetDef {
  type: string;
  title: string;
  icon: string;
  defaultLayout: WidgetLayout;
  Component: FC<LiveWidgetProps>;
}

const REGISTRY = new Map<string, WidgetDef>();

export function registerWidget(def: WidgetDef): void {
  REGISTRY.set(def.type, def);
}

export function getWidget(type: string): WidgetDef | undefined {
  return REGISTRY.get(type);
}

export function allWidgets(): WidgetDef[] {
  return Array.from(REGISTRY.values());
}
