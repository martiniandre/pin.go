jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageTag: 'pt-BR', languageCode: 'pt' }],
}));

jest.mock('@expo-google-fonts/nunito/useFonts', () => ({
  useFonts: jest.fn(() => [true, null]),
}));

jest.mock('@expo-google-fonts/nunito/400Regular', () => ({
  Nunito_400Regular: 'Nunito_400Regular',
}));

jest.mock('@expo-google-fonts/nunito/600SemiBold', () => ({
  Nunito_600SemiBold: 'Nunito_600SemiBold',
}));

jest.mock('@expo-google-fonts/nunito/700Bold', () => ({
  Nunito_700Bold: 'Nunito_700Bold',
}));

jest.mock('@expo-google-fonts/nunito/800ExtraBold', () => ({
  Nunito_800ExtraBold: 'Nunito_800ExtraBold',
}));

jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (key: string) => store.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      store.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      store.delete(key);
    }),
  };
});

jest.mock('react-native-mmkv', () => {
  class MockMMKV {
    private data = new Map<string, string>();
    getString(key: string) {
      return this.data.get(key);
    }
    set(key: string, value: string) {
      this.data.set(key, value);
    }
    remove(key: string) {
      this.data.delete(key);
    }
    clearAll() {
      this.data.clear();
    }
  }
  return {
    createMMKV: () => new MockMMKV(),
    MMKV: MockMMKV,
  };
});
