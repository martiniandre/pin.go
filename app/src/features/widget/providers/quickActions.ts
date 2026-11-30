import { NativeModules } from 'react-native';

import type { QuickActionsPort } from '../ports';
import type { QuickActionDefinition } from '../types';

interface NativePingoQuickActionsModule {
  setShortcutItems?: (items: QuickActionDefinition[]) => Promise<void>;
}

function getNativeQuickActionsModule(): NativePingoQuickActionsModule | undefined {
  return (NativeModules as { PingoQuickActions?: NativePingoQuickActionsModule }).PingoQuickActions;
}

export function buildDefaultQuickActions(params: {
  cupLabel: string;
  bottleLabel: string;
  cupMl: number;
  bottleMl: number;
}): QuickActionDefinition[] {
  return [
    {
      id: 'log_cup',
      title: params.cupLabel,
      subtitle: `${params.cupMl} ml`,
      url: 'pingo://quick-log?container=cup&source=shortcut',
    },
    {
      id: 'log_bottle',
      title: params.bottleLabel,
      subtitle: `${params.bottleMl} ml`,
      url: 'pingo://quick-log?container=bottle&source=shortcut',
    },
  ];
}

export class NativeQuickActionsAdapter implements QuickActionsPort {
  private lastRegistered: QuickActionDefinition[] = [];

  async setShortcuts(items: QuickActionDefinition[]): Promise<void> {
    this.lastRegistered = items;
    const nativeModule = getNativeQuickActionsModule();
    if (nativeModule?.setShortcutItems) {
      await nativeModule.setShortcutItems(items);
    }
  }

  async getRegisteredShortcuts(): Promise<QuickActionDefinition[]> {
    return [...this.lastRegistered];
  }
}

export class FakeQuickActionsAdapter implements QuickActionsPort {
  items: QuickActionDefinition[] = [];

  async setShortcuts(items: QuickActionDefinition[]): Promise<void> {
    this.items = [...items];
  }

  async getRegisteredShortcuts(): Promise<QuickActionDefinition[]> {
    return [...this.items];
  }
}

export const defaultQuickActionsAdapter = new NativeQuickActionsAdapter();
