package com.example

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavType
import androidx.navigation.compose.*
import androidx.navigation.navArgument
import com.example.data.local.PyqEntity
import com.example.data.local.StudyMaterialEntity
import com.example.ui.CampusViewModel
import com.example.ui.Routes
import com.example.ui.components.BrandLogo
import com.example.ui.components.CampusShell
import com.example.ui.components.ReaderDocument
import com.example.ui.components.ReaderModalDialog
import com.example.ui.screens.*
import com.example.ui.screens.auth.LoginScreen
import com.example.ui.screens.auth.OnboardingScreen
import com.example.ui.screens.auth.RegisterScreen
import com.example.ui.theme.CampusLifeTheme
import com.example.ui.theme.RoyalBlue

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val repository = (application as CampusLifeApp).container.repository
        setContent {
            val viewModel: CampusViewModel = viewModel(factory = CampusViewModel.factory(repository))
            val uiState by viewModel.uiState.collectAsStateWithLifecycle()

            CampusLifeTheme(appearance = uiState.displayPreferences.appearance) {
                CampusAppRoot(viewModel = viewModel, uiState = uiState)
            }
        }
    }
}

@Composable
private fun CampusAppRoot(
    viewModel: CampusViewModel,
    uiState: com.example.ui.CampusUiState,
) {
    val snackbarHostState = remember { SnackbarHostState() }
    val navController = rememberNavController()
    var activeReader by remember { mutableStateOf<ReaderDocument?>(null) }

    LaunchedEffect(uiState.toastMessage) {
        val msg = uiState.toastMessage
        if (msg != null) {
            snackbarHostState.showSnackbar(msg, duration = SnackbarDuration.Short)
            viewModel.clearToast()
        }
    }

    if (!uiState.initialized) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                BrandLogo(size = 56.dp, showTagline = true)
                CircularProgressIndicator(color = RoyalBlue)
            }
        }
        return
    }

    val openMaterialReader: (StudyMaterialEntity) -> Unit = { mat ->
        viewModel.recordRecentView("material", mat.id, mat.title, mat.subjectCode)
        activeReader = ReaderDocument(
            id = mat.id,
            itemType = "material",
            title = mat.title,
            subtitle = "${mat.subjectCode} • ${mat.semesterLabel}".trim(' ', '•'),
            fileName = mat.fileName,
            fileSize = mat.fileSizeLabel,
            body = mat.contentBody,
            isBookmarked = mat.id in uiState.savedMaterialIds,
        )
    }

    val openPyqReader: (PyqEntity) -> Unit = { pyq ->
        viewModel.recordRecentView("pyq", pyq.id, pyq.title, pyq.subjectCode)
        activeReader = ReaderDocument(
            id = pyq.id,
            itemType = "pyq",
            title = pyq.title,
            subtitle = "${pyq.examTypeCode} • ${pyq.examYear} • ${pyq.subjectCode}",
            fileName = pyq.fileName,
            fileSize = pyq.fileSizeLabel,
            body = pyq.contentBody,
            isBookmarked = false,
        )
    }

    val openRecent: (String, Long) -> Unit = { type, id ->
        if (type == "pyq") {
            uiState.pyqs.firstOrNull { it.id == id }?.let(openPyqReader)
        } else {
            uiState.materials.firstOrNull { it.id == id }?.let(openMaterialReader)
        }
    }

    val user = uiState.activeUser
    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route ?: Routes.DASHBOARD

    val navigateTab: (String) -> Unit = { target ->
        navController.navigate(target) {
            launchSingleTop = true
            restoreState = true
        }
    }

    if (user == null) {
        Scaffold(snackbarHost = { SnackbarHost(snackbarHostState) }) { _ ->
            NavHost(navController = navController, startDestination = Routes.LOGIN) {
                composable(Routes.LOGIN) {
                    LoginScreen(
                        onLogin = { id, pw, done, err ->
                            viewModel.login(id, pw, { done() }, err)
                        },
                        onNavigateToSignUp = { navController.navigate(Routes.SIGNUP) },
                        onShowMessage = { viewModel.showToast(it) },
                    )
                }
                composable(Routes.SIGNUP) {
                    RegisterScreen(
                        onRegister = { name, uname, email, pw, done, err ->
                            viewModel.register(name, uname, email, pw, { done() }, err)
                        },
                        onNavigateToLogin = { navController.popBackStack() },
                    )
                }
            }
        }
    } else if (!user.onboardingCompleted) {
        Scaffold(snackbarHost = { SnackbarHost(snackbarHostState) }) { _ ->
            OnboardingScreen(
                uiState = uiState,
                onComplete = { uniId, colId, crId, brId, yrId, semId, name, gender, session ->
                    viewModel.completeOnboarding(uniId, colId, crId, brId, yrId, semId, name, gender, session) {}
                },
                onLogout = { viewModel.logout() },
            )
        }
    } else {
        CampusShell(
            uiState = uiState,
            currentRoute = currentRoute,
            onNavigate = navigateTab,
            onLogout = { viewModel.logout() },
            snackbarHostState = snackbarHostState,
        ) { innerPadding ->
            NavHost(navController = navController, startDestination = Routes.DASHBOARD) {
                composable(Routes.DASHBOARD) {
                    DashboardScreen(
                        uiState = uiState,
                        onNavigate = navigateTab,
                        onOpenRecent = openRecent,
                        contentPadding = innerPadding,
                    )
                }
                composable(Routes.MATERIALS) {
                    MaterialsScreen(
                        uiState = uiState,
                        onNavigate = navigateTab,
                        onToggleSave = viewModel::toggleSaveMaterial,
                        onOpenReader = openMaterialReader,
                        onDownload = viewModel::recordMaterialDownload,
                        contentPadding = innerPadding,
                    )
                }
                composable(Routes.SYLLABUS) {
                    SyllabusScreen(
                        uiState = uiState,
                        onNavigate = navigateTab,
                        onOpenReader = openMaterialReader,
                        onDownload = viewModel::recordMaterialDownload,
                        contentPadding = innerPadding,
                    )
                }
                composable(Routes.SUBJECTS) {
                    SubjectsScreen(
                        uiState = uiState,
                        onNavigate = navigateTab,
                        contentPadding = innerPadding,
                    )
                }
                composable(Routes.EXAMS) {
                    ExamsScreen(
                        uiState = uiState,
                        onOpenPyq = openPyqReader,
                        onDownloadPyq = viewModel::recordPyqDownload,
                        contentPadding = innerPadding,
                    )
                }
                composable(Routes.QUESTIONS) {
                    QuestionsScreen(
                        uiState = uiState,
                        onToggleBookmark = viewModel::toggleBookmarkQuestion,
                        contentPadding = innerPadding,
                    )
                }
                composable(Routes.PYQS) {
                    PyqsScreen(
                        uiState = uiState,
                        onOpenPyq = openPyqReader,
                        onDownloadPyq = viewModel::recordPyqDownload,
                        contentPadding = innerPadding,
                    )
                }
                composable(Routes.SAVED) {
                    SavedScreen(
                        uiState = uiState,
                        onToggleSaveMaterial = viewModel::toggleSaveMaterial,
                        onToggleBookmarkQuestion = viewModel::toggleBookmarkQuestion,
                        onOpenMaterial = openMaterialReader,
                        onOpenRecent = openRecent,
                        contentPadding = innerPadding,
                    )
                }
                composable(Routes.NOTIFICATIONS) {
                    NotificationsScreen(
                        uiState = uiState,
                        onSetPushEnabled = viewModel::setPushEnabled,
                        onMarkRead = viewModel::markNotificationRead,
                        onMarkAllRead = viewModel::markAllNotificationsRead,
                        onDeleteNotification = viewModel::deleteNotification,
                        onNavigate = navigateTab,
                        contentPadding = innerPadding,
                    )
                }
                composable(
                    route = Routes.ANNOUNCEMENT_DETAIL,
                    arguments = listOf(navArgument("id") { type = NavType.LongType }),
                ) { entry ->
                    val id = entry.arguments?.getLong("id") ?: 0L
                    AnnouncementDetailScreen(
                        announcementId = id,
                        uiState = uiState,
                        onBack = { navController.popBackStack() },
                        contentPadding = innerPadding,
                    )
                }
                composable(Routes.PROFILE) {
                    val completion = remember(user, uiState.courses) {
                        viewModel.repository.computeProfileCompletion(user, uiState.courses)
                    }
                    ProfileScreen(
                        uiState = uiState,
                        completion = completion,
                        onUpdateUser = viewModel::updateProfile,
                        onVerifyEmail = viewModel::verifyEmailLocally,
                        onChangePassword = viewModel::changePassword,
                        onSetAppearance = viewModel::setAppearance,
                        onSetLanguage = viewModel::setLanguage,
                        onDeleteAccount = { viewModel.deleteAccount {} },
                        onLogout = { viewModel.logout() },
                        onNavigate = navigateTab,
                        contentPadding = innerPadding,
                    )
                }
                composable(Routes.ADMIN) {
                    AdminScreen(
                        uiState = uiState,
                        onAddMaterial = viewModel::addMaterial,
                        onDeleteMaterial = viewModel::deleteMaterial,
                        onAddQuestion = viewModel::addQuestion,
                        onBulkImportQuestions = viewModel::bulkImportQuestions,
                        onDeleteQuestion = viewModel::deleteQuestion,
                        onAddPyq = viewModel::addPyq,
                        onDeletePyq = viewModel::deletePyq,
                        onPublishAnnouncement = viewModel::publishAnnouncement,
                        onDeleteAnnouncement = viewModel::deleteAnnouncement,
                        onAddSubject = viewModel::addSubject,
                        onResolveReport = viewModel::resolveReport,
                        onUpdateUserRole = viewModel::updateUserRole,
                        contentPadding = innerPadding,
                    )
                }
            }
        }
    }

    // Keep reader bookmark state synced with uiState
    val currentReader = activeReader
    if (currentReader != null) {
        val synced = if (currentReader.itemType == "material") {
            currentReader.copy(isBookmarked = currentReader.id in uiState.savedMaterialIds)
        } else currentReader

        ReaderModalDialog(
            document = synced,
            onDismiss = { activeReader = null },
            onToggleBookmark = if (synced.itemType == "material") {
                { viewModel.toggleSaveMaterial(synced.id) }
            } else null,
            onDownload = {
                if (synced.itemType == "pyq") viewModel.recordPyqDownload(synced.id, synced.title)
                else viewModel.recordMaterialDownload(synced.id, synced.title)
            },
            onSubmitReport = { reason ->
                viewModel.submitReport(synced.itemType, synced.id, synced.title, reason)
            },
        )
    }
}
