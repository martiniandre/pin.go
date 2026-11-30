import { createNotificationPort } from '../notifications';

describe('createNotificationPort', () => {
  it('returns granted status and Expo push token when native module succeeds', async () => {
    const port = createNotificationPort(() => ({
      getPermissionsAsync: async () => ({ status: 'granted' }),
      requestPermissionsAsync: async () => ({ status: 'granted' }),
      getExpoPushTokenAsync: async () => ({ data: 'ExponentPushToken[live-token]' }),
    }));

    expect(await port.getStatus()).toBe('granted');
    expect(await port.requestPermission()).toEqual({
      status: 'granted',
      pushToken: 'ExponentPushToken[live-token]',
    });
  });

  it('falls back safely when native module is unavailable', async () => {
    const port = createNotificationPort(() => null);
    expect(await port.getStatus()).toBe('undetermined');
    expect(await port.requestPermission()).toEqual({ status: 'denied', pushToken: null });
  });
});
