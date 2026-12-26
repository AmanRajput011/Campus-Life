package com.example.data.local

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.example.data.model.AppLanguage
import com.example.data.model.AppearanceMode
import com.example.data.model.DisplayPreferences
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.campusDataStore by preferencesDataStore(name = "campus_life_prefs")

class PreferencesStore(private val context: Context) {
    private object Keys {
        val ACTIVE_USER_ID = longPreferencesKey("active_user_id")
        val APPEARANCE = stringPreferencesKey("appearance_mode")
        val COMPACT_MODE = booleanPreferencesKey("compact_mode")
        val REDUCE_MOTION = booleanPreferencesKey("reduce_motion")
        val LANGUAGE = stringPreferencesKey("app_language")
        val PUSH_ENABLED = booleanPreferencesKey("push_enabled")
    }

    val activeUserId: Flow<Long?> = context.campusDataStore.data.map { prefs ->
        prefs[Keys.ACTIVE_USER_ID]?.takeIf { it > 0L }
    }

    val displayPreferences: Flow<DisplayPreferences> = context.campusDataStore.data.map { prefs ->
        DisplayPreferences(
            appearance = AppearanceMode.fromKey(prefs[Keys.APPEARANCE]),
            compactMode = prefs[Keys.COMPACT_MODE] ?: false,
            reduceMotion = prefs[Keys.REDUCE_MOTION] ?: false,
            language = AppLanguage.fromKey(prefs[Keys.LANGUAGE]),
        )
    }

    val pushEnabled: Flow<Boolean> = context.campusDataStore.data.map { prefs ->
        prefs[Keys.PUSH_ENABLED] ?: false
    }

    suspend fun setActiveUserId(userId: Long?) {
        context.campusDataStore.edit { prefs ->
            if (userId == null || userId <= 0L) {
                prefs.remove(Keys.ACTIVE_USER_ID)
            } else {
                prefs[Keys.ACTIVE_USER_ID] = userId
            }
        }
    }

    suspend fun saveDisplayPreferences(display: DisplayPreferences) {
        context.campusDataStore.edit { prefs ->
            prefs[Keys.APPEARANCE] = display.appearance.key
            prefs[Keys.COMPACT_MODE] = display.compactMode
            prefs[Keys.REDUCE_MOTION] = display.reduceMotion
            prefs[Keys.LANGUAGE] = display.language.key
        }
    }

    suspend fun setPushEnabled(enabled: Boolean) {
        context.campusDataStore.edit { prefs ->
            prefs[Keys.PUSH_ENABLED] = enabled
        }
    }
}
