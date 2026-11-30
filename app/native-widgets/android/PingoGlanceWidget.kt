// pin.go Android Jetpack Glance Widget & 1-tap ActionCallback (RF-25, RNF-04, RNF-19)
package app.pingo.mobile.widget

import android.content.Context
import androidx.glance.GlanceId
import androidx.glance.action.ActionParameters
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.action.ActionCallback
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.util.UUID

object PingoWidgetPrefs {
    const val PREFS_NAME = "group.app.pingo.mobile"
    const val SNAPSHOT_KEY = "pingo.widget.snapshot"
    const val PENDING_TAPS_KEY = "pingo.widget.pending_taps"
}

class LogCupActionCallback : ActionCallback {
    override suspend fun onAction(
        context: Context,
        glanceId: GlanceId,
        parameters: ActionParameters
    ) {
        recordWidgetTap(context, container = "cup")
        GlanceAppWidgetManager(context).getGlanceIds(PingoGlanceWidget::class.java).forEach { id ->
            PingoGlanceWidget().update(context, id)
        }
    }
}

class LogBottleActionCallback : ActionCallback {
    override suspend fun onAction(
        context: Context,
        glanceId: GlanceId,
        parameters: ActionParameters
    ) {
        recordWidgetTap(context, container = "bottle")
        GlanceAppWidgetManager(context).getGlanceIds(PingoGlanceWidget::class.java).forEach { id ->
            PingoGlanceWidget().update(context, id)
        }
    }
}

internal fun recordWidgetTap(context: Context, container: String) {
    val prefs = context.getSharedPreferences(PingoWidgetPrefs.PREFS_NAME, Context.MODE_PRIVATE)
    val snapshot = JSONObject(
        prefs.getString(PingoWidgetPrefs.SNAPSHOT_KEY, null)
            ?: """{"petName":"Pingo","petColor":"blue","petState":"happy","lives":2,"maxLives":4,"todayMl":0,"goalMl":2000,"defaultCupMl":250,"defaultBottleMl":500}"""
    )
    val volume = if (container == "bottle") {
        snapshot.optInt("defaultBottleMl", 500)
    } else {
        snapshot.optInt("defaultCupMl", 250)
    }
    val nowIso = Instant.now().toString()
    val pending = JSONArray(prefs.getString(PingoWidgetPrefs.PENDING_TAPS_KEY, "[]"))
    pending.put(
        JSONObject()
            .put("id", UUID.randomUUID().toString())
            .put("container", container)
            .put("volumeMl", volume)
            .put("loggedAt", nowIso)
            .put("source", "widget")
    )
    snapshot.put("todayMl", snapshot.optInt("todayMl", 0) + volume)
    snapshot.put("updatedAt", nowIso)
    prefs.edit()
        .putString(PingoWidgetPrefs.PENDING_TAPS_KEY, pending.toString())
        .putString(PingoWidgetPrefs.SNAPSHOT_KEY, snapshot.toString())
        .apply()
}

abstract class PingoGlanceWidget : GlanceAppWidget()
