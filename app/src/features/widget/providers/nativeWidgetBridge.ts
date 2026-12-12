import { NativeModules } from 'react-native';

import { offlineStorage } from '@/shared/lib/offlineStorage';

import type { WidgetBridgePort } from '../ports';
import {
  WIDGET_APP_GROUP_ID,
  WIDGET_PENDING_TAPS_STORAGE_KEY,
  WIDGET_SNAPSHOT_STORAGE_KEY,
  type WidgetPendingTap,
  type WidgetSnapshot,
} from '../types';

interface NativePingoWidgetBridgeModule {
  setSnapshotJson?: (appGroup: string, json: string) => Promise<void>;
  getPendingTapsJson?: (appGroup: string) => Promise<string | null>;
  clearPendingTaps?: (appGroup: string) => Promise<void>;
  clearSnapshot?: () => Promise<void>;
  reloadAllTimelines?: () => Promise<void>;
}

function getNativeWidgetModule(): NativePingoWidgetBridgeModule | undefined {
  return (NativeModules as { PingoWidgetBridge?: NativePingoWidgetBridgeModule }).PingoWidgetBridge;
}

export class NativeWidgetBridge implements WidgetBridgePort {
  async syncSnapshot(snapshot: WidgetSnapshot): Promise<void> {
    const serialized = JSON.stringify(snapshot);
    offlineStorage.set(WIDGET_SNAPSHOT_STORAGE_KEY, serialized);
    const nativeModule = getNativeWidgetModule();
    if (nativeModule?.setSnapshotJson) {
      await nativeModule.setSnapshotJson(WIDGET_APP_GROUP_ID, serialized);
    }
    await this.reloadTimelines();
  }

  async getSnapshot(): Promise<WidgetSnapshot | null> {
    const raw = offlineStorage.getString(WIDGET_SNAPSHOT_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    try {
      return JSON.parse(raw) as WidgetSnapshot;
    } catch {
      return null;
    }
  }

  async recordPendingTap(tap: WidgetPendingTap): Promise<void> {
    const existing = this.readLocalPendingTaps();
    if (existing.some((item) => item.id === tap.id)) {
      return;
    }
    offlineStorage.set(WIDGET_PENDING_TAPS_STORAGE_KEY, JSON.stringify([...existing, tap]));
  }

  async drainPendingTaps(): Promise<WidgetPendingTap[]> {
    const combined = new Map<string, WidgetPendingTap>();
    for (const item of this.readLocalPendingTaps()) {
      combined.set(item.id, item);
    }

    const nativeModule = getNativeWidgetModule();
    if (nativeModule?.getPendingTapsJson) {
      const nativeRaw = await nativeModule.getPendingTapsJson(WIDGET_APP_GROUP_ID);
      if (nativeRaw) {
        try {
          const parsed = JSON.parse(nativeRaw) as WidgetPendingTap[];
          for (const item of parsed) {
            combined.set(item.id, item);
          }
        } catch {
          // Ignore malformed native payload.
        }
      }
      await nativeModule.clearPendingTaps?.(WIDGET_APP_GROUP_ID);
    }

    offlineStorage.remove(WIDGET_PENDING_TAPS_STORAGE_KEY);
    return Array.from(combined.values());
  }

  async reloadTimelines(): Promise<void> {
    const nativeModule = getNativeWidgetModule();
    if (nativeModule?.reloadAllTimelines) {
      await nativeModule.reloadAllTimelines();
    }
  }

  async clearSnapshot(): Promise<void> {
    offlineStorage.remove(WIDGET_SNAPSHOT_STORAGE_KEY);
    offlineStorage.remove(WIDGET_PENDING_TAPS_STORAGE_KEY);
    const nativeModule = getNativeWidgetModule();
    if (nativeModule?.clearSnapshot) {
      await nativeModule.clearSnapshot();
    }
  }

  private readLocalPendingTaps(): WidgetPendingTap[] {
    const raw = offlineStorage.getString(WIDGET_PENDING_TAPS_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    try {
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as WidgetPendingTap[]) : [];
    } catch {
      return [];
    }
  }
}

export class FakeWidgetBridge implements WidgetBridgePort {
  snapshot: WidgetSnapshot | null = null;
  pendingTaps: WidgetPendingTap[] = [];
  reloadCount = 0;

  async syncSnapshot(snapshot: WidgetSnapshot): Promise<void> {
    this.snapshot = snapshot;
    this.reloadCount += 1;
  }

  async getSnapshot(): Promise<WidgetSnapshot | null> {
    return this.snapshot;
  }

  async recordPendingTap(tap: WidgetPendingTap): Promise<void> {
    if (!this.pendingTaps.some((item) => item.id === tap.id)) {
      this.pendingTaps.push(tap);
    }
  }

  async drainPendingTaps(): Promise<WidgetPendingTap[]> {
    const drained = [...this.pendingTaps];
    this.pendingTaps = [];
    return drained;
  }

  async reloadTimelines(): Promise<void> {
    this.reloadCount += 1;
  }

  async clearSnapshot(): Promise<void> {
    this.snapshot = null;
    this.pendingTaps = [];
    this.reloadCount += 1;
  }
}

export const defaultWidgetBridge = new NativeWidgetBridge();
