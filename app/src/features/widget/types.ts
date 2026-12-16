import type { PetColor, PetState } from '@/features/pet/types';

export const WIDGET_APP_GROUP_ID = 'group.app.pingo.mobile';
export const WIDGET_SNAPSHOT_STORAGE_KEY = 'pingo.widget.snapshot';
export const WIDGET_PENDING_TAPS_STORAGE_KEY = 'pingo.widget.pending_taps';

export type QuickActionId = 'log_cup' | 'log_bottle';

export interface WidgetSnapshot {
  petName: string;
  petColor: PetColor;
  petState: PetState;
  lives: number;
  maxLives: number;
  todayMl: number;
  goalMl: number;
  defaultCupMl: number;
  defaultBottleMl: number;
  language?: 'pt-BR' | 'en';
  snapshotDate?: string;
  updatedAt: string;
}

export interface WidgetPendingTap {
  id: string;
  container: 'cup' | 'bottle';
  volumeMl: number;
  loggedAt: string;
  source: 'widget' | 'shortcut';
}

export interface QuickActionDefinition {
  id: QuickActionId;
  title: string;
  subtitle: string;
  url: string;
}
