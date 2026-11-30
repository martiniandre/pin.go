import { createMMKV } from 'react-native-mmkv';

export const offlineStorage = createMMKV({ id: 'pingo-offline-storage' });
