/**
 * Expo Config Plugin configuring:
 * 1) iOS App Group + Home Icon Quick Actions (UIApplicationShortcutItems)
 * 2) Android AppWidget (PingoWidgetProvider.kt + zero-clip layout + pressed states + direct broadcast logging + midnight rollover + direct AppWidgetManager updates)
 * 3) Android App Icon Long-Press Shortcuts (res/xml/shortcuts.xml + MainActivity meta-data + EN/PT-BR strings)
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
  <string name="pingo_widget_description">Mostra seu pet e registra água direto da tela inicial</string>
</resources>
`;

const SHORTCUT_STRINGS_EN_XML = `<?xml version="1.0" encoding="utf-8"?>
<resources>
  <string name="pingo_shortcut_cup_short">Log cup</string>
  <string name="pingo_shortcut_cup_long">Log a cup in pin.go</string>
  <string name="pingo_shortcut_bottle_short">Log bottle</string>
  <string name="pingo_shortcut_bottle_long">Log a bottle in pin.go</string>
  <string name="pingo_widget_description">Shows your pet and logs water right from your home screen</string>
</resources>
`;

const WIDGET_INFO_XML = `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
  android:minWidth="250dp"
  android:minHeight="110dp"
  android:minResizeWidth="180dp"
  android:minResizeHeight="104dp"
  android:targetCellWidth="4"
  android:targetCellHeight="2"
  android:updatePeriodMillis="1800000"
  android:initialLayout="@layout/pingo_widget"
  android:previewLayout="@layout/pingo_widget"
  android:description="@string/pingo_widget_description"
  android:resizeMode="horizontal|vertical"
  android:widgetCategory="home_screen" />
`;

const WIDGET_LAYOUT_XML = `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
  android:id="@android:id/background"
  android:layout_width="match_parent"
  android:layout_height="match_parent"
  android:orientation="vertical"
  android:gravity="center_vertical"
  android:paddingLeft="12dp"
  android:paddingRight="12dp"
  android:paddingTop="10dp"
  android:paddingBottom="10dp"
  android:background="@drawable/pingo_widget_bg">

  <LinearLayout
    android:id="@+id/pingo_widget_header_area"
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    android:orientation="horizontal"
    android:gravity="center_vertical">

    <FrameLayout
      android:id="@+id/pingo_widget_pet_box"
      android:layout_width="54dp"
      android:layout_height="54dp"
      android:background="@drawable/pingo_widget_pet_box_happy">

      <ImageView
        android:id="@+id/pingo_widget_pet_icon"
        android:layout_width="40dp"
        android:layout_height="40dp"
        android:layout_gravity="center"
        android:contentDescription="Pingo"
        android:scaleType="fitCenter"
        android:src="@drawable/ic_pingo_drop" />
    </FrameLayout>

    <LinearLayout
      android:layout_width="0dp"
      android:layout_height="wrap_content"
      android:layout_weight="1"
      android:layout_marginStart="10dp"
      android:orientation="vertical">

      <TextView
        android:id="@+id/pingo_widget_header"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:ellipsize="end"
        android:includeFontPadding="false"
        android:maxLines="1"
        android:text="PINGO · ANIMADO"
        android:textColor="#556070"
        android:textSize="10sp"
        android:textStyle="bold" />

      <TextView
        android:id="@+id/pingo_widget_volume"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="2dp"
        android:ellipsize="end"
        android:includeFontPadding="false"
        android:maxLines="1"
        android:text="0 ml"
        android:textColor="#14202E"
        android:textSize="18sp"
        android:textStyle="bold" />

      <TextView
        android:id="@+id/pingo_widget_submeta"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="2dp"
        android:ellipsize="end"
        android:includeFontPadding="false"
        android:maxLines="1"
        android:text="de 2.000 ml · 2 de 4 vidas"
        android:textColor="#556070"
        android:textSize="11sp" />

      <ProgressBar
        android:id="@+id/pingo_widget_progress"
        style="@android:style/Widget.ProgressBar.Horizontal"
        android:layout_width="match_parent"
        android:layout_height="7dp"
        android:layout_marginTop="5dp"
        android:max="2000"
        android:progress="0"
        android:progressDrawable="@drawable/pingo_widget_progress" />
    </LinearLayout>
  </LinearLayout>

  <LinearLayout
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    android:layout_marginTop="8dp"
    android:orientation="horizontal">

    <TextView
      android:id="@+id/pingo_widget_log_cup_btn"
      android:layout_width="0dp"
      android:layout_height="36dp"
      android:layout_weight="1"
      android:background="@drawable/pingo_widget_btn_primary_bg"
      android:clickable="true"
      android:ellipsize="end"
      android:gravity="center"
      android:includeFontPadding="false"
      android:maxLines="1"
      android:paddingLeft="6dp"
      android:paddingRight="6dp"
      android:text="+ Copo 250 ml"
      android:textColor="#FFFFFF"
      android:textSize="12sp"
      android:textStyle="bold" />

    <TextView
      android:id="@+id/pingo_widget_log_bottle_btn"
      android:layout_width="0dp"
      android:layout_height="36dp"
      android:layout_marginStart="8dp"
      android:layout_weight="1"
      android:background="@drawable/pingo_widget_btn_secondary_bg"
      android:clickable="true"
      android:ellipsize="end"
      android:gravity="center"
      android:includeFontPadding="false"
      android:maxLines="1"
      android:paddingLeft="6dp"
      android:paddingRight="6dp"
      android:text="+ Garrafa 500 ml"
      android:textColor="#14202E"
      android:textSize="12sp"
      android:textStyle="bold" />
  </LinearLayout>
</LinearLayout>
`;

const WIDGET_BG_DRAWABLE = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="#FFFFFF" />
  <stroke android:width="1dp" android:color="#D9E2EC" />
  <corners android:radius="22dp" />
</shape>
`;

const WIDGET_PET_BOX_HAPPY_DRAWABLE = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="#E3F0FC" />
  <corners android:radius="16dp" />
</shape>
`;

const WIDGET_PET_BOX_TIRED_DRAWABLE = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="#FFF4DB" />
  <corners android:radius="16dp" />
</shape>
`;

const WIDGET_PET_BOX_MUTED_DRAWABLE = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="#EEF2F6" />
  <corners android:radius="16dp" />
</shape>
`;

const WIDGET_BTN_PRIMARY_DRAWABLE = `<?xml version="1.0" encoding="utf-8"?>
<selector xmlns:android="http://schemas.android.com/apk/res/android">
  <item android:state_pressed="true">
    <shape android:shape="rectangle">
      <solid android:color="#0959AA" />
      <corners android:radius="12dp" />
    </shape>
  </item>
  <item>
    <shape android:shape="rectangle">
      <solid android:color="#0B6BCB" />
      <corners android:radius="12dp" />
    </shape>
  </item>
</selector>
`;

const WIDGET_BTN_SECONDARY_DRAWABLE = `<?xml version="1.0" encoding="utf-8"?>
<selector xmlns:android="http://schemas.android.com/apk/res/android">
  <item android:state_pressed="true">
    <shape android:shape="rectangle">
      <solid android:color="#EEF3F8" />
      <stroke android:width="1dp" android:color="#C9D3DE" />
      <corners android:radius="12dp" />
    </shape>
  </item>
  <item>
    <shape android:shape="rectangle">
      <solid android:color="#FFFFFF" />
      <stroke android:width="1dp" android:color="#D9E2EC" />
      <corners android:radius="12dp" />
    </shape>
  </item>
</selector>
`;

const WIDGET_PROGRESS_DRAWABLE = `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
  <item android:id="@android:id/background">
    <shape android:shape="rectangle">
      <solid android:color="#E3F0FC" />
      <corners android:radius="4dp" />
    </shape>
  </item>
  <item android:id="@android:id/progress">
    <clip>
      <shape android:shape="rectangle">
        <solid android:color="#0B6BCB" />
        <corners android:radius="4dp" />
      </shape>
    </clip>
  </item>
</layer-list>
`;

function buildPetDropVector(fillColor, highlightColor) {
  return `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
  android:width="48dp"
  android:height="48dp"
  android:viewportWidth="100"
  android:viewportHeight="100">
  <path
    android:fillColor="#DCE7F2"
    android:pathData="M24,90 A26,5 0 1,0 76,90 A26,5 0 1,0 24,90 Z" />
  <path
    android:fillColor="${fillColor}"
    android:strokeColor="#1E3A5F"
    android:strokeWidth="3.5"
    android:strokeLineJoin="round"
    android:pathData="M50,12 C50,12 20,47 20,65 C20,81 33.4,91 50,91 C66.6,91 80,81 80,65 C80,47 50,12 50,12 Z" />
  <path
    android:fillColor="${highlightColor}"
    android:pathData="M34,47 C30,54 28,60 28,65 C28,68 30,69 31.5,67 C33,65 34,58 37,50 C38,47 35.5,45 34,47 Z" />
  <path
    android:fillColor="#F4A3B4"
    android:pathData="M28,68 A5.5,3.8 0 1,0 39,68 A5.5,3.8 0 1,0 28,68 Z" />
  <path
    android:fillColor="#F4A3B4"
    android:pathData="M61,68 A5.5,3.8 0 1,0 72,68 A5.5,3.8 0 1,0 61,68 Z" />
  <path
    android:strokeColor="#1E3A5F"
    android:strokeWidth="3.5"
    android:strokeLineCap="round"
    android:fillColor="#00000000"
    android:pathData="M35,61 Q39,55 43,61" />
  <path
    android:strokeColor="#1E3A5F"
    android:strokeWidth="3.5"
    android:strokeLineCap="round"
    android:fillColor="#00000000"
    android:pathData="M57,61 Q61,55 65,61" />
  <path
    android:strokeColor="#1E3A5F"
    android:strokeWidth="3.5"
    android:strokeLineCap="round"
    android:fillColor="#00000000"
    android:pathData="M43,69 Q50,76 57,69" />
</vector>
`;
}

const WIDGET_PET_DROP_VECTOR = buildPetDropVector('#5BB8F5', '#BFE3FA');
const WIDGET_PET_DROP_TEAL_VECTOR = buildPetDropVector('#5FD0C0', '#C2F0E9');
const WIDGET_PET_DROP_LILAC_VECTOR = buildPetDropVector('#B49CF2', '#E2D8FA');
const WIDGET_PET_DROP_ORANGE_VECTOR = buildPetDropVector('#F7B96B', '#FDE3C0');

function buildWidgetProviderKt(packageName) {
  return `package ${packageName}

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject
import java.text.NumberFormat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID

class PingoWidgetProvider : AppWidgetProvider() {
  companion object {
    const val ACTION_LOG_CUP = "${packageName}.widget.ACTION_LOG_CUP"
    const val ACTION_LOG_BOTTLE = "${packageName}.widget.ACTION_LOG_BOTTLE"
    private const val SNAPSHOT_KEY = "snapshot_json"
    private const val PENDING_TAPS_KEY = "pending_taps_json"

    private fun localTodayDate(): String =
      SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

    fun updateAllWidgets(context: Context) {
      val manager = AppWidgetManager.getInstance(context)
      val component = ComponentName(context, PingoWidgetProvider::class.java)
      val ids = manager.getAppWidgetIds(component)
      if (ids.isNotEmpty()) {
        renderWidgets(context, manager, ids)
      }
      PingoCompactWidgetProvider.updateAllCompactWidgets(context)
    }

    private fun renderWidgets(
      context: Context,
      appWidgetManager: AppWidgetManager,
      appWidgetIds: IntArray
    ) {
      val prefs = context.getSharedPreferences("${WIDGET_PREFS_NAME}", Context.MODE_PRIVATE)
      val raw = prefs.getString(SNAPSHOT_KEY, null)
      val json = try {
        if (raw != null) JSONObject(raw) else null
      } catch (_: Exception) {
        null
      }

      val isSignedIn = json != null
      val savedLang = json?.optString("language", "") ?: ""
      val isEnglish = if (savedLang.isNotBlank()) {
        savedLang.startsWith("en", ignoreCase = true)
      } else {
        Locale.getDefault().language.equals("en", ignoreCase = true)
      }
      val displayLocale = if (isEnglish) Locale.US else Locale("pt", "BR")
      val formatter = NumberFormat.getIntegerInstance(displayLocale)

      val petName = (json?.optString("petName", "Pingo") ?: "Pingo").ifBlank { "Pingo" }
      val petColor = json?.optString("petColor", "blue") ?: "blue"
      val petState = json?.optString("petState", "happy") ?: "happy"
      val petDrawableRes = when (petColor) {
        "teal" -> R.drawable.ic_pingo_drop_teal
        "lilac" -> R.drawable.ic_pingo_drop_lilac
        "orange" -> R.drawable.ic_pingo_drop_orange
        else -> R.drawable.ic_pingo_drop
      }
      val petBoxBgRes = when {
        !isSignedIn -> R.drawable.pingo_widget_pet_box_happy
        petState == "tired" || petState == "sleepy" -> R.drawable.pingo_widget_pet_box_tired
        petState == "fainted" || petState == "paused" -> R.drawable.pingo_widget_pet_box_muted
        else -> R.drawable.pingo_widget_pet_box_happy
      }

      val lives = json?.optInt("lives", 2) ?: 2
      val maxLives = json?.optInt("maxLives", 4) ?: 4
      val snapshotDate = json?.optString("snapshotDate", "") ?: ""
      val isStaleDay = snapshotDate.isNotBlank() && snapshotDate != localTodayDate()
      val todayMl = if (isStaleDay) 0 else (json?.optInt("todayMl", 0) ?: 0).coerceAtLeast(0)
      val goalMl = (json?.optInt("goalMl", 2000) ?: 2000).coerceAtLeast(1)
      val cupMl = (json?.optInt("defaultCupMl", 250) ?: 250).coerceAtLeast(50)
      val bottleMl = (json?.optInt("defaultBottleMl", 500) ?: 500).coerceAtLeast(100)

      val stateLabel = if (isEnglish) {
        when (petState) {
          "tired" -> "TIRED"
          "sleepy" -> "SLEEPY"
          "fainted" -> "FAINTED"
          "paused" -> "PAUSED"
          else -> "HAPPY"
        }
      } else {
        when (petState) {
          "tired" -> "CANSADO"
          "sleepy" -> "COM SONO"
          "fainted" -> "DESMAIADO"
          "paused" -> "PAUSADO"
          else -> "ANIMADO"
        }
      }

      val formattedToday = formatter.format(todayMl)
      val formattedGoal = formatter.format(goalMl)
      val formattedCup = formatter.format(cupMl)
      val formattedBottle = formatter.format(bottleMl)

      val headerText = if (isSignedIn) {
        "\${petName.uppercase(displayLocale)} · $stateLabel"
      } else {
        "PIN.GO"
      }
      val volumeText = if (isSignedIn) {
        "$formattedToday ml"
      } else if (isEnglish) {
        "Tap to sign in"
      } else {
        "Toque para entrar"
      }
      val submetaText = if (!isSignedIn) {
        if (isEnglish) "Keep your pet hydrated" else "Cuide da sua gota todo dia"
      } else if (isEnglish) {
        "of $formattedGoal ml · $lives of $maxLives lives"
      } else {
        "de $formattedGoal ml · $lives de $maxLives vidas"
      }
      val cupButtonLabel = if (isEnglish) "+ Cup $formattedCup ml" else "+ Copo $formattedCup ml"
      val bottleButtonLabel = if (isEnglish) "+ Bottle $formattedBottle ml" else "+ Garrafa $formattedBottle ml"

      for (appWidgetId in appWidgetIds) {
        val views = RemoteViews(context.packageName, R.layout.pingo_widget)
        views.setInt(R.id.pingo_widget_pet_box, "setBackgroundResource", petBoxBgRes)
        views.setImageViewResource(R.id.pingo_widget_pet_icon, petDrawableRes)
        views.setTextViewText(R.id.pingo_widget_header, headerText)
        views.setTextViewText(R.id.pingo_widget_volume, volumeText)
        views.setTextViewText(R.id.pingo_widget_submeta, submetaText)
        views.setProgressBar(
          R.id.pingo_widget_progress,
          goalMl,
          if (isSignedIn) todayMl.coerceAtMost(goalMl) else 0,
          false
        )
        views.setTextViewText(R.id.pingo_widget_log_cup_btn, cupButtonLabel)
        views.setTextViewText(R.id.pingo_widget_log_bottle_btn, bottleButtonLabel)

        val openAppIntent = PendingIntent.getActivity(
          context,
          appWidgetId * 10 + 3,
          Intent(Intent.ACTION_VIEW, Uri.parse("pingo://")).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
          },
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        if (isSignedIn) {
          val cupBroadcast = PendingIntent.getBroadcast(
            context,
            appWidgetId * 10 + 1,
            Intent(context, PingoWidgetProvider::class.java).apply {
              action = ACTION_LOG_CUP
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
          )

          val bottleBroadcast = PendingIntent.getBroadcast(
            context,
            appWidgetId * 10 + 2,
            Intent(context, PingoWidgetProvider::class.java).apply {
              action = ACTION_LOG_BOTTLE
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
          )

          views.setOnClickPendingIntent(R.id.pingo_widget_log_cup_btn, cupBroadcast)
          views.setOnClickPendingIntent(R.id.pingo_widget_log_bottle_btn, bottleBroadcast)
        } else {
          views.setOnClickPendingIntent(R.id.pingo_widget_log_cup_btn, openAppIntent)
          views.setOnClickPendingIntent(R.id.pingo_widget_log_bottle_btn, openAppIntent)
        }
        views.setOnClickPendingIntent(R.id.pingo_widget_header_area, openAppIntent)

        appWidgetManager.updateAppWidget(appWidgetId, views)
      }
    }
  }

  override fun onReceive(context: Context, intent: Intent) {
    super.onReceive(context, intent)
    when (intent.action) {
      ACTION_LOG_CUP -> {
        recordDirectTap(context, "cup")
        updateAllWidgets(context)
      }
      ACTION_LOG_BOTTLE -> {
        recordDirectTap(context, "bottle")
        updateAllWidgets(context)
      }
    }
  }

  override fun onUpdate(
    context: Context,
    appWidgetManager: AppWidgetManager,
    appWidgetIds: IntArray
  ) {
    renderWidgets(context, appWidgetManager, appWidgetIds)
  }

  private fun recordDirectTap(context: Context, container: String) {
    val prefs = context.getSharedPreferences("${WIDGET_PREFS_NAME}", Context.MODE_PRIVATE)
    val raw = prefs.getString(SNAPSHOT_KEY, null) ?: return
    val snapshot = try {
      JSONObject(raw)
    } catch (_: Exception) {
      return
    }

    val todayStr = localTodayDate()
    val snapshotDate = snapshot.optString("snapshotDate", "")
    val baseTodayMl = if (snapshotDate.isNotBlank() && snapshotDate != todayStr) {
      0
    } else {
      snapshot.optInt("todayMl", 0).coerceAtLeast(0)
    }

    val cupMl = snapshot.optInt("defaultCupMl", 250).coerceAtLeast(50)
    val bottleMl = snapshot.optInt("defaultBottleMl", 500).coerceAtLeast(100)
    val volumeMl = if (container == "bottle") bottleMl else cupMl
    val nextToday = baseTodayMl + volumeMl

    val isoFormat = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
      timeZone = TimeZone.getTimeZone("UTC")
    }
    val nowIso = isoFormat.format(Date())

    snapshot.put("todayMl", nextToday)
    snapshot.put("snapshotDate", todayStr)
    snapshot.put("updatedAt", nowIso)
    val currentState = snapshot.optString("petState", "happy")
    if (currentState == "fainted") {
      snapshot.put("petState", "happy")
      if (snapshot.optInt("lives", 0) == 0) {
        snapshot.put("lives", 1)
      }
    } else if (currentState == "tired" || currentState == "sleepy") {
      snapshot.put("petState", "happy")
    }

    val pending = try {
      JSONArray(prefs.getString(PENDING_TAPS_KEY, "[]"))
    } catch (_: Exception) {
      JSONArray()
    }
    pending.put(
      JSONObject()
        .put("id", UUID.randomUUID().toString())
        .put("container", container)
        .put("volumeMl", volumeMl)
        .put("loggedAt", nowIso)
        .put("source", "widget")
    )

    prefs.edit()
      .putString(SNAPSHOT_KEY, snapshot.toString())
      .putString(PENDING_TAPS_KEY, pending.toString())
      .commit()
  }
}
`;
}

function buildWidgetBridgeModuleKt(packageName) {
  return `package ${packageName}

import android.content.Context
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
      val pendingRaw = prefs.getString("pending_taps_json", null)
      val hasPendingTaps = !pendingRaw.isNullOrBlank() && pendingRaw != "[]"
      if (!hasPendingTaps) {
        prefs.edit().putString("snapshot_json", json).apply()
        PingoWidgetProvider.updateAllWidgets(reactContext)
      }
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("WIDGET_SYNC_ERROR", e)
    }
  }

  @ReactMethod
  fun getPendingTapsJson(appGroup: String, promise: Promise) {
    try {
      val prefs = reactContext.getSharedPreferences("${WIDGET_PREFS_NAME}", Context.MODE_PRIVATE)
      promise.resolve(prefs.getString("pending_taps_json", null))
    } catch (e: Exception) {
      promise.reject("WIDGET_READ_TAPS_ERROR", e)
    }
  }

  @ReactMethod
  fun clearPendingTaps(appGroup: String, promise: Promise) {
    try {
      val prefs = reactContext.getSharedPreferences("${WIDGET_PREFS_NAME}", Context.MODE_PRIVATE)
      prefs.edit().remove("pending_taps_json").apply()
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("WIDGET_CLEAR_TAPS_ERROR", e)
    }
  }

  @ReactMethod
  fun clearSnapshot(promise: Promise) {
    try {
      val prefs = reactContext.getSharedPreferences("${WIDGET_PREFS_NAME}", Context.MODE_PRIVATE)
      prefs.edit()
        .remove("snapshot_json")
        .remove("pending_taps_json")
        .apply()
      PingoWidgetProvider.updateAllWidgets(reactContext)
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("WIDGET_CLEAR_SNAPSHOT_ERROR", e)
    }
  }

  @ReactMethod
  fun reloadAllTimelines(promise: Promise) {
    try {
      PingoWidgetProvider.updateAllWidgets(reactContext)
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("WIDGET_RELOAD_ERROR", e)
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

const WIDGET_COMPACT_INFO_XML = `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:minWidth="110dp"
    android:minHeight="56dp"
    android:targetCellWidth="2"
    android:targetCellHeight="1"
    android:updatePeriodMillis="1800000"
    android:initialLayout="@layout/pingo_widget_compact"
    android:resizeMode="horizontal"
    android:widgetCategory="home_screen" />
`;

const WIDGET_COMPACT_LAYOUT_XML = `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_compact_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/pingo_widget_bg"
    android:gravity="center_vertical"
    android:orientation="horizontal"
    android:paddingStart="10dp"
    android:paddingEnd="10dp"
    android:paddingTop="8dp"
    android:paddingBottom="8dp">

    <LinearLayout
        android:id="@+id/widget_compact_pet_area"
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:layout_weight="1"
        android:gravity="center_vertical"
        android:orientation="horizontal">

        <ImageView
            android:id="@+id/widget_compact_pet_icon"
            android:layout_width="34dp"
            android:layout_height="34dp"
            android:contentDescription="Pingo"
            android:scaleType="fitCenter"
            android:src="@drawable/ic_pingo_drop" />

        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_marginStart="8dp"
            android:layout_weight="1"
            android:orientation="vertical">

            <TextView
                android:id="@+id/widget_compact_name"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:ellipsize="end"
                android:maxLines="1"
                android:text="Pingo"
                android:textColor="#14202E"
                android:textSize="13sp"
                android:textStyle="bold" />

            <TextView
                android:id="@+id/widget_compact_volume"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:ellipsize="end"
                android:maxLines="1"
                android:text="0 ml"
                android:textColor="#556070"
                android:textSize="11sp" />
        </LinearLayout>
    </LinearLayout>

    <TextView
        android:id="@+id/widget_compact_cup_btn"
        android:layout_width="wrap_content"
        android:layout_height="36dp"
        android:layout_marginStart="6dp"
        android:background="@drawable/pingo_widget_btn_primary_bg"
        android:gravity="center"
        android:paddingStart="12dp"
        android:paddingEnd="12dp"
        android:maxLines="1"
        android:text="+ Copo"
        android:textColor="#FFFFFF"
        android:textSize="12sp"
        android:textStyle="bold" />
</LinearLayout>
`;

function buildCompactWidgetProviderKt(packageName) {
  return `package ${packageName}

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews
import org.json.JSONObject
import java.text.NumberFormat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class PingoCompactWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(
    context: Context,
    appWidgetManager: AppWidgetManager,
    appWidgetIds: IntArray
  ) {
    renderCompactWidgets(context, appWidgetManager, appWidgetIds)
  }

  companion object {
    private const val SNAPSHOT_KEY = "snapshot_json"

    private fun localTodayDate(): String =
      SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

    fun updateAllCompactWidgets(context: Context) {
      val manager = AppWidgetManager.getInstance(context)
      val component = ComponentName(context, PingoCompactWidgetProvider::class.java)
      val ids = manager.getAppWidgetIds(component)
      if (ids.isNotEmpty()) {
        renderCompactWidgets(context, manager, ids)
      }
    }

    private fun renderCompactWidgets(
      context: Context,
      appWidgetManager: AppWidgetManager,
      appWidgetIds: IntArray
    ) {
      val prefs = context.getSharedPreferences("${WIDGET_PREFS_NAME}", Context.MODE_PRIVATE)
      val raw = prefs.getString(SNAPSHOT_KEY, null)
      val json = try {
        if (raw != null) JSONObject(raw) else null
      } catch (_: Exception) {
        null
      }

      val isSignedOut = json == null
      val snapshotDate = json?.optString("snapshotDate", "") ?: ""
      val todayDate = localTodayDate()
      val isStaleDay = !isSignedOut && snapshotDate.isNotEmpty() && snapshotDate != todayDate

      val lang = json?.optString("language", "pt-BR") ?: "pt-BR"
      val isEn = lang.startsWith("en", ignoreCase = true)
      val petName = json?.optString("petName", "Pingo") ?: "Pingo"
      val petColor = json?.optString("petColor", "blue") ?: "blue"
      val totalMl = if (isStaleDay || isSignedOut) 0 else (json?.optInt("totalMl", 0) ?: 0)
      val numberLocale = if (isEn) Locale.US else Locale("pt", "BR")
      val fmt = NumberFormat.getIntegerInstance(numberLocale)

      val dropDrawable = when (petColor) {
        "teal" -> R.drawable.ic_pingo_drop_teal
        "lilac" -> R.drawable.ic_pingo_drop_lilac
        "orange" -> R.drawable.ic_pingo_drop_orange
        else -> R.drawable.ic_pingo_drop
      }

      val openAppIntent = PendingIntent.getActivity(
        context,
        200,
        Intent(Intent.ACTION_VIEW, Uri.parse("pingo://")).apply {
          flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        },
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )

      val logCupIntent = if (isSignedOut) {
        openAppIntent
      } else {
        PendingIntent.getBroadcast(
          context,
          201,
          Intent(context, PingoWidgetProvider::class.java).apply {
            action = PingoWidgetProvider.ACTION_LOG_CUP
          },
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
      }

      for (appWidgetId in appWidgetIds) {
        val views = RemoteViews(context.packageName, R.layout.pingo_widget_compact)
        views.setImageViewResource(R.id.widget_compact_pet_icon, dropDrawable)
        views.setTextViewText(R.id.widget_compact_name, if (isSignedOut) "pin.go" else petName)
        views.setTextViewText(
          R.id.widget_compact_volume,
          if (isSignedOut) (if (isEn) "Tap to sign in" else "Toque para entrar") else "\${fmt.format(totalMl)} ml"
        )
        views.setTextViewText(
          R.id.widget_compact_cup_btn,
          if (isSignedOut) (if (isEn) "Open" else "Abrir") else (if (isEn) "+ Cup" else "+ Copo")
        )
        views.setOnClickPendingIntent(R.id.widget_compact_pet_area, openAppIntent)
        views.setOnClickPendingIntent(R.id.widget_compact_cup_btn, logCupIntent)
        appWidgetManager.updateAppWidget(appWidgetId, views)
      }
    }
  }
}
`;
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
      const packageName = mod.android?.package ?? 'app.pingo.mobile';
      application.receiver.push({
        $: {
          'android:name': '.PingoWidgetProvider',
          'android:exported': 'true',
          'android:label': 'pin.go',
        },
        'intent-filter': [
          {
            action: [
              { $: { 'android:name': 'android.appwidget.action.APPWIDGET_UPDATE' } },
              { $: { 'android:name': `${packageName}.widget.ACTION_LOG_CUP` } },
              { $: { 'android:name': `${packageName}.widget.ACTION_LOG_BOTTLE` } },
            ],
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

    const hasCompactReceiver = application.receiver.some(
      (r) => r.$?.['android:name'] === '.PingoCompactWidgetProvider',
    );
    if (!hasCompactReceiver) {
      application.receiver.push({
        $: {
          'android:name': '.PingoCompactWidgetProvider',
          'android:exported': 'true',
          'android:label': 'pin.go (2x1)',
        },
        'intent-filter': [
          {
            action: [
              { $: { 'android:name': 'android.appwidget.action.APPWIDGET_UPDATE' } },
            ],
          },
        ],
        'meta-data': [
          {
            $: {
              'android:name': 'android.appwidget.provider',
              'android:resource': '@xml/pingo_widget_compact_info',
            },
          },
        ],
      });
    }

    return mod;
  });

  nextConfig = withMainApplication(nextConfig, (mod) => {
    const src = mod.modResults.contents;
    if (src.includes('PingoWidgetBridgePackage()')) {
      return mod;
    }
    const applyPattern = /PackageList\(this\)\.packages\.apply\s*\{/;
    if (applyPattern.test(src)) {
      mod.modResults.contents = src.replace(
        applyPattern,
        'PackageList(this).packages.apply {\n              add(PingoWidgetBridgePackage())',
      );
      return mod;
    }
    const plainPattern = /PackageList\(this\)\.packages\b/;
    if (plainPattern.test(src)) {
      mod.modResults.contents = src.replace(
        plainPattern,
        'PackageList(this).packages.apply { add(PingoWidgetBridgePackage()) }',
      );
      return mod;
    }
    throw new Error(
      '[withPingoWidgets] Failed to register PingoWidgetBridgePackage in MainApplication.kt',
    );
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
      writeFileEnsuringDir(
        path.join(resDir, 'xml', 'pingo_widget_compact_info.xml'),
        WIDGET_COMPACT_INFO_XML,
      );
      writeFileEnsuringDir(path.join(resDir, 'values', 'pingo_widgets.xml'), SHORTCUT_STRINGS_XML);
      writeFileEnsuringDir(
        path.join(resDir, 'values-en', 'pingo_widgets.xml'),
        SHORTCUT_STRINGS_EN_XML,
      );
      writeFileEnsuringDir(path.join(resDir, 'layout', 'pingo_widget.xml'), WIDGET_LAYOUT_XML);
      writeFileEnsuringDir(
        path.join(resDir, 'layout', 'pingo_widget_compact.xml'),
        WIDGET_COMPACT_LAYOUT_XML,
      );
      writeFileEnsuringDir(
        path.join(resDir, 'drawable', 'pingo_widget_bg.xml'),
        WIDGET_BG_DRAWABLE,
      );
      writeFileEnsuringDir(
        path.join(resDir, 'drawable', 'pingo_widget_pet_box_happy.xml'),
        WIDGET_PET_BOX_HAPPY_DRAWABLE,
      );
      writeFileEnsuringDir(
        path.join(resDir, 'drawable', 'pingo_widget_pet_box_tired.xml'),
        WIDGET_PET_BOX_TIRED_DRAWABLE,
      );
      writeFileEnsuringDir(
        path.join(resDir, 'drawable', 'pingo_widget_pet_box_muted.xml'),
        WIDGET_PET_BOX_MUTED_DRAWABLE,
      );
      writeFileEnsuringDir(
        path.join(resDir, 'drawable', 'pingo_widget_btn_primary_bg.xml'),
        WIDGET_BTN_PRIMARY_DRAWABLE,
      );
      writeFileEnsuringDir(
        path.join(resDir, 'drawable', 'pingo_widget_btn_secondary_bg.xml'),
        WIDGET_BTN_SECONDARY_DRAWABLE,
      );
      writeFileEnsuringDir(
        path.join(resDir, 'drawable', 'pingo_widget_progress.xml'),
        WIDGET_PROGRESS_DRAWABLE,
      );
      writeFileEnsuringDir(
        path.join(resDir, 'drawable', 'ic_pingo_drop.xml'),
        WIDGET_PET_DROP_VECTOR,
      );
      writeFileEnsuringDir(
        path.join(resDir, 'drawable', 'ic_pingo_drop_teal.xml'),
        WIDGET_PET_DROP_TEAL_VECTOR,
      );
      writeFileEnsuringDir(
        path.join(resDir, 'drawable', 'ic_pingo_drop_lilac.xml'),
        WIDGET_PET_DROP_LILAC_VECTOR,
      );
      writeFileEnsuringDir(
        path.join(resDir, 'drawable', 'ic_pingo_drop_orange.xml'),
        WIDGET_PET_DROP_ORANGE_VECTOR,
      );
      writeFileEnsuringDir(
        path.join(packageDir, 'PingoWidgetProvider.kt'),
        buildWidgetProviderKt(packageName),
      );
      writeFileEnsuringDir(
        path.join(packageDir, 'PingoCompactWidgetProvider.kt'),
        buildCompactWidgetProviderKt(packageName),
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
