package com.example

import android.app.Application
import com.example.data.CampusRepository
import com.example.data.local.CampusDatabase
import com.example.data.local.PreferencesStore

class AppContainer(application: Application) {
    private val database by lazy { CampusDatabase.getInstance(application) }
    private val prefsStore by lazy { PreferencesStore(application) }
    val repository by lazy { CampusRepository(database.dao(), prefsStore) }
}

class CampusLifeApp : Application() {
    lateinit var container: AppContainer
        private set

    override fun onCreate() {
        super.onCreate()
        container = AppContainer(this)
    }
}
