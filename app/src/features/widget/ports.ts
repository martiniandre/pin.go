import type { QuickActionDefinition, WidgetPendingTap, WidgetSnapshot } from './types';

export interface WidgetBridgePort {
  syncSnapshot(snapshot: WidgetSnapshot): Promise<void>;
  getSnapshot(): Promise<WidgetSnapshot | null>;
  recordPendingTap(tap: WidgetPendingTap): Promise<void>;
  drainPendingTaps(): Promise<WidgetPendingTap[]>;
  reloadTimelines(): Promise<void>;
  clearSnapshot?(): Promise<void>;
}

export interface QuickActionsPort {
  setShortcuts(items: QuickActionDefinition[]): Promise<void>;
  getRegisteredShortcuts(): Promise<QuickActionDefinition[]>;
}
