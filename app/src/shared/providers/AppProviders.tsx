import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { createContext, useContext, useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import {
  SafeAreaProvider,
  initialWindowMetrics,
  type Metrics,
} from 'react-native-safe-area-context';

import type { AccountApiClient } from '@/shared/api/client';
import i18n from '@/shared/i18n';
import {
  defaultNotificationPort,
  type NotificationPermissionPort,
} from '@/shared/lib/notifications';
import type { SecureTokenStorage } from '@/shared/lib/secureStorage';

import {
  AuthProvider,
  type InitialAuthSnapshot,
  type OAuthProviderPort,
} from './AuthProvider';

const DEFAULT_SAFE_AREA_METRICS: Metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const NotificationPortContext = createContext<NotificationPermissionPort>(defaultNotificationPort);

export function useNotificationPort(): NotificationPermissionPort {
  return useContext(NotificationPortContext);
}

export interface AppProvidersProps {
  children: React.ReactNode;
  apiClient?: AccountApiClient;
  tokenStorage?: SecureTokenStorage;
  oauthProvider?: OAuthProviderPort;
  notificationPort?: NotificationPermissionPort;
  initialAuthSnapshot?: InitialAuthSnapshot;
}

export function AppProviders({
  children,
  apiClient,
  tokenStorage,
  oauthProvider,
  notificationPort = defaultNotificationPort,
  initialAuthSnapshot,
}: AppProvidersProps) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: 1,
            staleTime: 30_000,
            refetchOnWindowFocus: false,
            gcTime: process.env.NODE_ENV === 'test' ? 0 : 300_000,
          },
          mutations: {
            gcTime: process.env.NODE_ENV === 'test' ? 0 : 300_000,
          },
        },
      }),
  );

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics ?? DEFAULT_SAFE_AREA_METRICS}>
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={queryClient}>
          <NotificationPortContext.Provider value={notificationPort}>
            <AuthProvider
              apiClient={apiClient}
              tokenStorage={tokenStorage}
              oauthProvider={oauthProvider}
              initialSnapshot={initialAuthSnapshot}
            >
              {children}
            </AuthProvider>
          </NotificationPortContext.Provider>
        </QueryClientProvider>
      </I18nextProvider>
    </SafeAreaProvider>
  );
}
