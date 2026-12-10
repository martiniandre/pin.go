import type { ComponentRef, RefObject } from 'react';
import { Share, type View } from 'react-native';

export type ShareCardViewHandle = ComponentRef<typeof View>;

export interface ShareCardPayload {
  dialogTitle: string;
  fallbackTitle: string;
  fallbackMessage: string;
}

export interface ShareCardPort {
  shareCard(viewRef: RefObject<ShareCardViewHandle | null>, payload: ShareCardPayload): Promise<void>;
}

/**
 * Web-safe share shim: avoids bundling native react-native-view-shot / expo-sharing into Web output.
 */
export function createShareCardPort(): ShareCardPort {
  return {
    async shareCard(
      _viewRef: RefObject<ShareCardViewHandle | null>,
      payload: ShareCardPayload,
    ): Promise<void> {
      await Share.share({
        title: payload.fallbackTitle,
        message: payload.fallbackMessage,
      });
    },
  };
}

export const defaultShareCardPort = createShareCardPort();
