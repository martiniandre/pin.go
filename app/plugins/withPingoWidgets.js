/**
 * Expo Config Plugin configuring iOS App Group + Home Icon Quick Actions (UIApplicationShortcutItems)
 * and Android widget metadata for pin.go (RF-25, RF-26).
 */
const APP_GROUP_ID = 'group.app.pingo.mobile';

function withPingoWidgets(config) {
  const ios = config.ios ?? {};
  const entitlements = ios.entitlements ?? {};
  const existingGroups = Array.isArray(entitlements['com.apple.security.application-groups'])
    ? entitlements['com.apple.security.application-groups']
    : [];

  const appGroups = existingGroups.includes(APP_GROUP_ID)
    ? existingGroups
    : [...existingGroups, APP_GROUP_ID];

  const infoPlist = ios.infoPlist ?? {};
  const shortcutItems = [
    {
      UIApplicationShortcutItemType: 'app.pingo.mobile.log_cup',
      UIApplicationShortcutItemTitle: 'Registrar copo',
      UIApplicationShortcutItemSubtitle: '250 ml',
      UIApplicationShortcutItemUserInfo: {
        url: 'pingo://quick-log?container=cup&source=shortcut',
      },
    },
    {
      UIApplicationShortcutItemType: 'app.pingo.mobile.log_bottle',
      UIApplicationShortcutItemTitle: 'Registrar garrafa',
      UIApplicationShortcutItemSubtitle: '500 ml',
      UIApplicationShortcutItemUserInfo: {
        url: 'pingo://quick-log?container=bottle&source=shortcut',
      },
    },
  ];

  return {
    ...config,
    ios: {
      ...ios,
      entitlements: {
        ...entitlements,
        'com.apple.security.application-groups': appGroups,
      },
      infoPlist: {
        ...infoPlist,
        UIApplicationShortcutItems: shortcutItems,
      },
    },
  };
}

module.exports = withPingoWidgets;
