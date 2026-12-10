import type { ComponentRef, RefObject } from 'react';
import { Platform, Share, type View } from 'react-native';

export type ShareCardViewHandle = ComponentRef<typeof View>;

export interface ShareCardPayload {
  dialogTitle: string;
  fallbackTitle: string;
  fallbackMessage: string;
}

export interface ShareCardPort {
  shareCard(viewRef: RefObject<ShareCardViewHandle | null>, payload: ShareCardPayload): Promise<void>;
}

interface ViewShotModuleLike {
  captureRef: (
    viewRef: RefObject<ShareCardViewHandle | null> | ShareCardViewHandle,
    options?: { format?: 'png' | 'jpg'; quality?: number; result?: 'tmpfile' | 'data-uri' },
  ) => Promise<string>;
}

interface ExpoSharingModuleLike {
  isAvailableAsync: () => Promise<boolean>;
  shareAsync: (
    url: string,
    options?: { mimeType?: string; dialogTitle?: string; UTI?: string },
  ) => Promise<void>;
}

function loadViewShot(): ViewShotModuleLike | null {
  if (Platform.OS === 'web' || process.env.NODE_ENV === 'test') {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('react-native-view-shot') as ViewShotModuleLike;
  } catch {
    return null;
  }
}

function loadExpoSharing(): ExpoSharingModuleLike | null {
  if (Platform.OS === 'web' || process.env.NODE_ENV === 'test') {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-sharing') as ExpoSharingModuleLike;
  } catch {
    return null;
  }
}

/**
 * Captures the pet card View as a crisp PNG file and shares it via the native OS share sheet
 * (WhatsApp, Instagram Stories, etc.), falling back cleanly to text sharing on Web/tests (RF-60).
 */
export function createShareCardPort(
  getViewShot: () => ViewShotModuleLike | null = loadViewShot,
  getSharing: () => ExpoSharingModuleLike | null = loadExpoSharing,
): ShareCardPort {
  return {
    async shareCard(
      viewRef: RefObject<ShareCardViewHandle | null>,
      payload: ShareCardPayload,
    ): Promise<void> {
      const viewShot = getViewShot();
      const sharing = getSharing();

      if (viewShot && sharing && viewRef.current) {
        try {
          const canShareFile = await sharing.isAvailableAsync();
          if (canShareFile) {
            const uri = await viewShot.captureRef(viewRef, {
              format: 'png',
              quality: 1,
              result: 'tmpfile',
            });
            await sharing.shareAsync(uri, {
              mimeType: 'image/png',
              dialogTitle: payload.dialogTitle,
              UTI: 'public.png',
            });
            return;
          }
        } catch {
          // Fall through to text share if capture fails on an unsupported device.
        }
      }

      await Share.share({
        title: payload.fallbackTitle,
        message: payload.fallbackMessage,
      });
    },
  };
}

export const defaultShareCardPort = createShareCardPort();
