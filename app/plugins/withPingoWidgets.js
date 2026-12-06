/**
 * Expo Config Plugin configuring:
 * 1) iOS App Group + Home Icon Quick Actions (UIApplicationShortcutItems)
 * 2) Android AppWidget (PingoWidgetProvider.kt + layout + widget info + SharedPreferences bridge)
 * 3) Android App Icon Long-Press Shortcuts (res/xml/shortcuts.xml + MainActivity meta-data)
 * Covers RF-25 and RF-26 for native Android & iOS builds.
 */
const fs = require('node:fs');
const path = require('node:path');
const {
  withAndroidManifest,
  withDangerousMod,
  withMainApplication,
} = require('expo/config-plugins');

const APP_GROUP_ID = 'group.app.pingo.mobile';
const WIDGET_PREFS_NAME = 'PingoWidgetPrefs';

const SHORTCUTS_XML = `<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
  <shortcut
    android:shortcutId="log_cup"
    android:enabled="true"
    android:icon="@mipmap/ic_launcher"
    android:shortcutShortLabel="@string/pingo_shortcut_cup_short"
    android:shortcutLongLabel="@string/pingo_shortcut_cup_long">
    <intent
      android:action="android.intent.action.VIEW"
      android:data="pingo://quick-log?container=cup&amp;source=shortcut" />
  </shortcut>
  <shortcut
    android:shortcutId="log_bottle"
    android:enabled="true"
    android:icon="@mipmap/ic_launcher"
    android:shortcutShortLabel="@string/pingo_shortcut_bottle_short"
    android:shortcutLongLabel="@string/pingo_shortcut_bottle_long">
    <intent
      android:action="android.intent.action.VIEW"
      android:data="pingo://quick-log?container=bottle&amp;source=shortcut" />
  </shortcut>
</shortcuts>
`;

const SHORTCUT_STRINGS_XML = `<?xml version="1.0" encoding="utf-8"?>
<resources>
  <string name="pingo_shortcut_cup_short">Registrar copo</string>
  <string name="pingo_shortcut_cup_long">Registrar copo no pin.go</string>
  <string name="pingo_shortcut_bottle_short">Registrar garrafa</string>
  <string name="pingo_shortcut_bottle_long">Registrar garrafa no pin.go</string>
  <string name="pingo_widget_description">Mostra seu pet e registra 1 copo com um toque</string>
</resources>
`;

const WIDGET_INFO_XML = `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
  android:minWidth="180dp"
  android:minHeight="110dp"
  android:targetCellWidth="4"
  android:targetCellHeight="2"
  android:updatePeriodMillis="1800000"
  android:initialLayout="@layout/pingo_widget"
  android:description="@string/pingo_widget_description"
  android:resizeMode="horizontal|vertical"
  android:widgetCategory="home_screen" />
`;

const WIDGET_LAYOUT_XML = `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:id="@+id/pingo_widget_root"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:orientation="vertical"
  android:gravity="center_vertical"
  android:padding="14dp"
  android:background="@drawable/pingo_widget_bg">

  <LinearLayout
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    android:orientation="horizontal"
    android:gravity="center_vertical">

    <TextView
      android:id="@+id/pingo_widget_title"
      android:layout_width="0dp"
      android:layout_height="wrap_content"
      android:layout_weight="1"
      android:text="Pingo"
      android:textColor="#14202E"
      android:textSize="16sp"
      android:textStyle="bold" />

    <TextView
      android:id="@+id/pingo_widget_lives"
      android:layout_width="wrap_content"
      android:layout_height="wrap_content"
      android:text="2/4 vidas"
      android:textColor="#E5534B"
      android:textSize="12sp"
      android:textStyle="bold" />
  </LinearLayout>

  <TextView
    android:id="@+id/pingo_widget_today"
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    android:layout_marginTop="4dp"
    android:text="0 ml de 2000 ml"
    android:textColor="#556070"
    android:textSize="13sp" />

  <Button
    android:id="@+id/pingo_widget_log_btn"
    android:layout_width="match_parent"
    android:layout_height="40dp"
    android:layout_marginTop="10dp"
    android:background="@drawable/pingo_widget_btn_bg"
    android:text="+ Copo · 250 ml"
    android:textAllCaps="false"
    android:textColor="#FFFFFF"
    android:textSize="13sp"
    android:textStyle="bold" />
</LinearLayout>
`;

const WIDGET_BG_DRAWABLE = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="#FFFFFF" />
  <stroke android:width="1dp" android:color="#D9E2EC" />
  <corners android:radius="20dp" />
</shape>
`;

const WIDGET_BTN_DRAWABLE = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="#0B6BCB" />
  <corners android:radius="14dp" />
</shape>
`;

function buildWidgetProviderKt(packageName) {
  return `package ${packageName}

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews
import org.json.JSONObject

class PingoWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(
    context: Context,
    appWidgetManager: AppWidgetManager,
    appWidgetIds: IntArray
  ) {
    val prefs = context.getSharedPreferences("${WIDGET_PREFS_NAME}", Context.MODE_PRIVATE)
    val raw = prefs.getString("snapshot_json", null)
    val json = try {
      if (raw != null) JSONObject(raw) else null
    } catch (_: Exception) {
      null
    }

    val petName = json?.optString("petName", "Pingo") ?: "Pingo"
    val lives = json?.optInt("lives", 2) ?: 2
    val maxLives = json?.optInt("maxLives", 4) ?: 4
    val todayMl = json?.optInt("todayMl", 0) ?: 0
    val goalMl = json?.optInt("goalMl", 2000) ?: 2000
    val cupMl = json?.optInt("defaultCupMl", 250) ?: 250

    for (appWidgetId in appWidgetIds) {
      val views = RemoteViews(context.packageName, R.layout.pingo_widget)
      views.setTextViewText(R.id.pingo_widget_title, petName)
      views.setTextViewText(R.id.pingo_widget_lives, "$lives/$maxLives vidas")
      views.setTextViewText(R.id.pingo_widget_today, "$todayMl ml de $goalMl ml")
      views.setTextViewText(R.id.pingo_widget_log_btn, "+ Copo · $cupMl ml")

      val quickLogIntent = Intent(
        Intent.ACTION_VIEW,
        Uri.parse("pingo://quick-log?container=cup&source=widget")
      ).apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
      }
      val pendingIntent = PendingIntent.getActivity(
        context,
        appWidgetId,
        quickLogIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
      views.setOnClickPendingIntent(R.id.pingo_widget_log_btn, pendingIntent)
      views.setOnClickPendingIntent(R.id.pingo_widget_root, pendingIntent)

      appWidgetManager.updateAppWidget(appWidgetId, views)
    }
  }
}
`;
}

function buildWidgetBridgeModuleKt(packageName) {
  return `package ${packageName}

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager

class PingoWidgetBridgeModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "PingoWidgetBridge"

  @ReactMethod
  fun setSnapshotJson(appGroup: String, json: String, promise: Promise) {
    try {
      val prefs = reactContext.getSharedPreferences("${WIDGET_PREFS_NAME}", Context.MODE_PRIVATE)
      prefs.edit().putString("snapshot_json", json).apply()
      reloadWidgets()
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("WIDGET_SYNC_ERROR", e)
    }
  }

  @ReactMethod
  fun reloadAllTimelines(promise: Promise) {
    try {
      reloadWidgets()
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("WIDGET_RELOAD_ERROR", e)
    }
  }

  private fun reloadWidgets() {
    val manager = AppWidgetManager.getInstance(reactContext)
    val component = ComponentName(reactContext, PingoWidgetProvider::class.java)
    val ids = manager.getAppWidgetIds(component)
    if (ids.isNotEmpty()) {
      val intent = Intent(reactContext, PingoWidgetProvider::class.java).apply {
        action = AppWidgetManager.ACTION_APPWIDGET_UPDATE
        putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
      }
      reactContext.sendBroadcast(intent)
    }
  }
}

class PingoWidgetBridgePackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(PingoWidgetBridgeModule(reactContext))

  override fun createViewManagers(
    reactContext: ReactApplicationContext
  ): List<ViewManager<*, *>> = emptyList()
}
`;
}

function writeFileEnsuringDir(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, 'utf8');
}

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

  let nextConfig = {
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

  nextConfig = withAndroidManifest(nextConfig, (mod) => {
    const manifest = mod.modResults;
    const application = manifest.manifest.application?.[0];
    if (!application) {
      return mod;
    }

    // 1. Register Android App Icon Shortcuts meta-data on MainActivity (RF-26)
    const mainActivity = application.activity?.find((act) =>
      act.$?.['android:name']?.endsWith('MainActivity'),
    );
    if (mainActivity) {
      mainActivity['meta-data'] = mainActivity['meta-data'] ?? [];
      const hasShortcutsMeta = mainActivity['meta-data'].some(
        (m) => m.$?.['android:name'] === 'android.app.shortcuts',
      );
      if (!hasShortcutsMeta) {
        mainActivity['meta-data'].push({
          $: {
            'android:name': 'android.app.shortcuts',
            'android:resource': '@xml/shortcuts',
          },
        });
      }
    }

    // 2. Register Android Home Screen Widget receiver (RF-25)
    application.receiver = application.receiver ?? [];
    const hasWidgetReceiver = application.receiver.some(
      (r) => r.$?.['android:name'] === '.PingoWidgetProvider',
    );
    if (!hasWidgetReceiver) {
      application.receiver.push({
        $: {
          'android:name': '.PingoWidgetProvider',
          'android:exported': 'true',
          'android:label': 'pin.go',
        },
        'intent-filter': [
          {
            action: [{ $: { 'android:name': 'android.appwidget.action.APPWIDGET_UPDATE' } }],
          },
        ],
        'meta-data': [
          {
            $: {
              'android:name': 'android.appwidget.provider',
              'android:resource': '@xml/pingo_widget_info',
            },
          },
        ],
      });
    }

    return mod;
  });

  nextConfig = withMainApplication(nextConfig, (mod) => {
    const src = mod.modResults.contents;
    if (!src.includes('PingoWidgetBridgePackage()')) {
      mod.modResults.contents = src.replace(
        'PackageList(this).packages.apply {',
        'PackageList(this).packages.apply {\n              add(PingoWidgetBridgePackage())',
      );
    }
    return mod;
  });

  nextConfig = withDangerousMod(nextConfig, [
    'android',
    async (mod) => {
      const projectRoot = mod.modRequest.platformProjectRoot;
      const packageName = mod.android?.package ?? 'app.pingo.mobile';
      const packageDir = path.join(
        projectRoot,
        'app',
        'src',
        'main',
        'java',
        ...packageName.split('.'),
      );
      const resDir = path.join(projectRoot, 'app', 'src', 'main', 'res');

      writeFileEnsuringDir(path.join(resDir, 'xml', 'shortcuts.xml'), SHORTCUTS_XML);
      writeFileEnsuringDir(path.join(resDir, 'xml', 'pingo_widget_info.xml'), WIDGET_INFO_XML);
      writeFileEnsuringDir(path.join(resDir, 'values', 'pingo_widgets.xml'), SHORTCUT_STRINGS_XML);
      writeFileEnsuringDir(path.join(resDir, 'layout', 'pingo_widget.xml'), WIDGET_LAYOUT_XML);
      writeFileEnsuringDir(
        path.join(resDir, 'drawable', 'pingo_widget_bg.xml'),
        WIDGET_BG_DRAWABLE,
      );
      writeFileEnsuringDir(
        path.join(resDir, 'drawable', 'pingo_widget_btn_bg.xml'),
        WIDGET_BTN_DRAWABLE,
      );
      writeFileEnsuringDir(
        path.join(packageDir, 'PingoWidgetProvider.kt'),
        buildWidgetProviderKt(packageName),
      );
      writeFileEnsuringDir(
        path.join(packageDir, 'PingoWidgetBridgeModule.kt'),
        buildWidgetBridgeModuleKt(packageName),
      );

      return mod;
    },
  ]);

  return nextConfig;
}

module.exports = withPingoWidgets;
