package com.example.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.data.local.UserProfileEntity
import com.example.data.model.*
import com.example.ui.CampusUiState
import com.example.ui.Routes
import com.example.ui.components.*
import com.example.ui.theme.*

@Composable
fun ProfileScreen(
    uiState: CampusUiState,
    completion: ProfileCompletionResult,
    onUpdateUser: (UserProfileEntity, String) -> Unit,
    onVerifyEmail: () -> Unit,
    onChangePassword: (String, String, () -> Unit, (String) -> Unit) -> Unit,
    onSetAppearance: (AppearanceMode) -> Unit,
    onSetLanguage: (AppLanguage) -> Unit,
    onDeleteAccount: () -> Unit,
    onLogout: () -> Unit,
    onNavigate: (String) -> Unit,
    contentPadding: PaddingValues,
) {
    val user = uiState.activeUser ?: return
    val copy = getProfileCopy(uiState.displayPreferences.language)

    var showEditIdentity by remember { mutableStateOf(false) }
    var showAcademicEditor by remember { mutableStateOf(false) }
    var showChangePassword by remember { mutableStateOf(false) }
    var showAppearance by remember { mutableStateOf(false) }
    var showLanguage by remember { mutableStateOf(false) }
    var showPrivacy by remember { mutableStateOf(false) }
    var showHelp by remember { mutableStateOf(false) }
    var showAbout by remember { mutableStateOf(false) }
    var showDeleteConfirm by remember { mutableStateOf(false) }

    // Academic cascading editor state
    var editUniId by remember(user) { mutableStateOf(user.universityId) }
    var editCollegeId by remember(user) { mutableStateOf(user.collegeId) }
    var editCourseId by remember(user) { mutableStateOf(user.courseId) }
    var editBranchId by remember(user) { mutableStateOf(user.branchId) }
    var editYearId by remember(user) { mutableStateOf(user.academicYearId) }
    var editSemId by remember(user) { mutableStateOf(user.semesterId) }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(
            start = 16.dp,
            end = 16.dp,
            top = contentPadding.calculateTopPadding() + 14.dp,
            bottom = contentPadding.calculateBottomPadding() + 24.dp,
        ),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        // Hero card
        item {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(24.dp))
                    .background(Brush.linearGradient(listOf(DeepNavy, RoyalBlueDark, RoyalBlue)))
                    .padding(18.dp),
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(14.dp),
                    ) {
                        Image(
                            painter = painterResource(welcomeAvatarRes(user.gender)),
                            contentDescription = "User avatar",
                            contentScale = ContentScale.Crop,
                            modifier = Modifier
                                .size(68.dp)
                                .clip(CircleShape)
                                .background(PureWhite.copy(alpha = 0.2f)),
                        )
                        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                            Text(user.fullName, style = MaterialTheme.typography.titleLarge, color = PureWhite)
                            Text(user.email, style = MaterialTheme.typography.bodySmall, color = PureWhite.copy(alpha = 0.85f))
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                SoftPillBadge(
                                    text = getRoleLabel(user.role),
                                    backgroundColor = AccentYellow,
                                    contentColor = DeepNavy,
                                )
                                SoftPillBadge(
                                    text = if (user.emailVerified) copy.verifiedEmail else copy.pendingVerification,
                                    backgroundColor = if (user.emailVerified) AccentGreenSoft else AccentOrangeSoft,
                                    contentColor = if (user.emailVerified) AccentGreenText else AccentOrangeDark,
                                )
                            }
                        }
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = { showEditIdentity = true },
                            colors = ButtonDefaults.buttonColors(containerColor = PureWhite, contentColor = DeepNavy),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.weight(1f).heightIn(min = 48.dp).testTag("edit_profile_button"),
                        ) {
                            Icon(Icons.Rounded.Edit, null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(copy.editProfile, maxLines = 1)
                        }
                        OutlinedButton(
                            onClick = onLogout,
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = PureWhite),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.heightIn(min = 48.dp).testTag("logout_button"),
                        ) {
                            Icon(Icons.Rounded.Logout, null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(copy.logOut)
                        }
                    }
                    if (!user.emailVerified) {
                        TextButton(
                            onClick = onVerifyEmail,
                            modifier = Modifier.heightIn(min = 48.dp),
                        ) {
                            Text("Verify Email Locally", color = AccentYellow, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }

        // Profile completion card
        item {
            CampusCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(copy.profileCompletion, style = MaterialTheme.typography.titleSmall, color = DeepNavy)
                    Text("${completion.percent}%", style = MaterialTheme.typography.titleSmall, color = RoyalBlue)
                }
                Spacer(Modifier.height(8.dp))
                LinearProgressIndicator(
                    progress = { completion.percent / 100f },
                    color = if (completion.percent >= 100) AccentGreenStrong else RoyalBlue,
                    trackColor = LightBlue,
                    modifier = Modifier.fillMaxWidth().height(8.dp).clip(RoundedCornerShape(99.dp)),
                )
                Spacer(Modifier.height(6.dp))
                Text(
                    text = if (completion.missingLabels.isEmpty()) copy.allSet
                    else "${copy.missingPrefix} ${completion.missingLabels.joinToString(", ")}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MutedSlate,
                )
            }
        }

        // Admin Console shortcut for admins
        if (uiState.isAdmin) {
            item {
                CampusCard(
                    containerColor = LightBlueSoft,
                    borderColor = RoyalBlue.copy(alpha = 0.4f),
                    onClick = { onNavigate(Routes.ADMIN) },
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Icon(Icons.Rounded.AdminPanelSettings, contentDescription = null, tint = RoyalBlue, modifier = Modifier.size(28.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(copy.adminTitle, style = MaterialTheme.typography.titleMedium, color = DeepNavy)
                            Text(copy.adminDesc, style = MaterialTheme.typography.bodySmall, color = MutedSlate)
                        }
                        Icon(Icons.Rounded.ChevronRight, contentDescription = copy.openAdmin, tint = RoyalBlue)
                    }
                }
            }
        }

        // Academic Information card + inline cascading editor
        item {
            CampusCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(copy.academicTitle, style = MaterialTheme.typography.titleMedium, color = DeepNavy)
                        Text(copy.academicSubtitle, style = MaterialTheme.typography.bodySmall, color = MutedSlate)
                    }
                    TextButton(
                        onClick = { showAcademicEditor = !showAcademicEditor },
                        modifier = Modifier.heightIn(min = 48.dp),
                    ) {
                        Text(if (showAcademicEditor) copy.cancel else "Edit", color = RoyalBlue, fontWeight = FontWeight.Bold)
                    }
                }
                Spacer(Modifier.height(8.dp))
                Text("University: ${uiState.activeUniversity?.name ?: "Not set"}", style = MaterialTheme.typography.bodyMedium, color = DeepNavy)
                Text("College: ${uiState.activeCollege?.name ?: "Not set"}", style = MaterialTheme.typography.bodyMedium, color = DeepNavy)
                Text("Course & Branch: ${uiState.activeCourse?.shortName ?: "Not set"}${uiState.activeBranch?.let { " • ${it.shortName}" } ?: ""}", style = MaterialTheme.typography.bodyMedium, color = DeepNavy)
                Text("Year & Semester: ${uiState.activeYear?.label ?: "Not set"} • ${uiState.activeSemester?.label ?: "Not set"}", style = MaterialTheme.typography.bodyMedium, color = DeepNavy)

                AnimatedVisibility(visible = showAcademicEditor) {
                    val edColleges = uiState.colleges.filter { it.universityId == editUniId }
                    val edCourses = uiState.courses.filter { it.universityId == editUniId }
                    val edCourse = uiState.courses.firstOrNull { it.id == editCourseId }
                    val edBranches = uiState.branches.filter { it.courseId == editCourseId }
                    val edYears = uiState.academicYears.filter { it.courseId == editCourseId }
                    // Strict Year N -> Sem 2N-1, 2N pairing
                    val edSemesters = uiState.semesters.filter { it.academicYearId == editYearId }

                    Column(
                        modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        HorizontalDivider(color = BorderBlueSoft)
                        CompactDropdownSelector(
                            label = "University",
                            selectedLabel = uiState.universities.firstOrNull { it.id == editUniId }?.shortName ?: "Select",
                            options = uiState.universities,
                            optionLabel = { "${it.shortName} — ${it.name}" },
                            onSelect = {
                                editUniId = it.id
                                editCollegeId = uiState.colleges.firstOrNull { c -> c.universityId == it.id }?.id
                                editCourseId = uiState.courses.firstOrNull { c -> c.universityId == it.id }?.id
                            },
                        )
                        if (edColleges.isNotEmpty()) {
                            CompactDropdownSelector(
                                label = "College",
                                selectedLabel = edColleges.firstOrNull { it.id == editCollegeId }?.name ?: "Select",
                                options = edColleges,
                                optionLabel = { it.name },
                                onSelect = { editCollegeId = it.id },
                            )
                        }
                        if (edCourses.isNotEmpty()) {
                            CompactDropdownSelector(
                                label = "Course",
                                selectedLabel = edCourse?.shortName ?: "Select",
                                options = edCourses,
                                optionLabel = { "${it.shortName} (${it.durationYears} yrs)" },
                                onSelect = { c ->
                                    editCourseId = c.id
                                    editBranchId = if (c.hasBranches) uiState.branches.firstOrNull { it.courseId == c.id }?.id else null
                                    val yr = uiState.academicYears.firstOrNull { it.courseId == c.id }
                                    editYearId = yr?.id
                                    editSemId = uiState.semesters.firstOrNull { it.academicYearId == yr?.id }?.id
                                },
                            )
                        }
                        if (edCourse?.hasBranches == true && edBranches.isNotEmpty()) {
                            CompactDropdownSelector(
                                label = "Branch",
                                selectedLabel = edBranches.firstOrNull { it.id == editBranchId }?.shortName ?: "Select",
                                options = edBranches,
                                optionLabel = { it.name },
                                onSelect = { editBranchId = it.id },
                            )
                        }
                        if (edYears.isNotEmpty()) {
                            CompactDropdownSelector(
                                label = "Academic Year",
                                selectedLabel = edYears.firstOrNull { it.id == editYearId }?.label ?: "Select",
                                options = edYears,
                                optionLabel = { "${it.label} (Sem ${it.yearNumber * 2 - 1} & ${it.yearNumber * 2})" },
                                onSelect = { yr ->
                                    editYearId = yr.id
                                    editSemId = uiState.semesters.firstOrNull { it.academicYearId == yr.id }?.id
                                },
                            )
                        }
                        if (edSemesters.isNotEmpty()) {
                            CompactDropdownSelector(
                                label = "Semester",
                                selectedLabel = edSemesters.firstOrNull { it.id == editSemId }?.label ?: "Select",
                                options = edSemesters,
                                optionLabel = { it.label },
                                onSelect = { editSemId = it.id },
                            )
                        }
                        PrimaryGradientButton(
                            text = copy.saveChanges,
                            onClick = {
                                onUpdateUser(
                                    user.copy(
                                        universityId = editUniId,
                                        collegeId = editCollegeId,
                                        courseId = editCourseId,
                                        branchId = if (edCourse?.hasBranches == true) editBranchId else null,
                                        academicYearId = editYearId,
                                        semesterId = editSemId,
                                    ),
                                    "Academic details updated!",
                                )
                                showAcademicEditor = false
                            },
                        )
                    }
                }
            }
        }

        // Notification preferences
        item {
            CampusCard {
                Text(copy.notificationsTitle, style = MaterialTheme.typography.titleMedium, color = DeepNavy)
                Text(copy.notificationsSubtitle, style = MaterialTheme.typography.bodySmall, color = MutedSlate)
                Spacer(Modifier.height(8.dp))
                PrefSwitchRow("New Study Materials", user.prefNewMaterials) {
                    onUpdateUser(user.copy(prefNewMaterials = it), "Preference updated.")
                }
                PrefSwitchRow("Exam Announcements", user.prefExamAnnouncements) {
                    onUpdateUser(user.copy(prefExamAnnouncements = it), "Preference updated.")
                }
                PrefSwitchRow("Exam Reminders", user.prefExamReminders) {
                    onUpdateUser(user.copy(prefExamReminders = it), "Preference updated.")
                }
                PrefSwitchRow("Syllabus Updates", user.prefSyllabusUpdates) {
                    onUpdateUser(user.copy(prefSyllabusUpdates = it), "Preference updated.")
                }
                PrefSwitchRow("College Events & Activities", user.prefEventsActivities) {
                    onUpdateUser(user.copy(prefEventsActivities = it), "Preference updated.")
                }
                PrefSwitchRow("Urgent Alerts", user.prefUrgentAlerts) {
                    onUpdateUser(user.copy(prefUrgentAlerts = it), "Preference updated.")
                }
            }
        }

        // Settings rows
        item {
            CampusCard {
                Text(copy.settingsTitle, style = MaterialTheme.typography.titleMedium, color = DeepNavy)
                Spacer(Modifier.height(6.dp))
                SettingRow("Appearance", uiState.displayPreferences.appearance.label, Icons.Outlined.Palette) { showAppearance = true }
                SettingRow("Language", uiState.displayPreferences.language.label, Icons.Outlined.Translate) { showLanguage = true }
                SettingRow("Change Password", "Update your local account password", Icons.Outlined.Lock) { showChangePassword = true }
                SettingRow("Privacy & Security", "Local device storage & session info", Icons.Outlined.Security) { showPrivacy = true }
                SettingRow("Help & Support", "Tips & demo account reference", Icons.Outlined.HelpOutline) { showHelp = true }
                SettingRow("About Campus Life", "Version 1.0 • Native Android Edition", Icons.Outlined.Info) { showAbout = true }
                HorizontalDivider(color = BorderBlueSoft, modifier = Modifier.padding(vertical = 6.dp))
                SettingRow("Delete Account", "Remove this account from device", Icons.Outlined.DeleteForever, tint = DangerRed) {
                    showDeleteConfirm = true
                }
            }
        }
    }

    if (showEditIdentity) {
        EditIdentityDialog(
            currentName = user.fullName,
            currentUsername = user.username,
            currentGender = user.gender,
            onDismiss = { showEditIdentity = false },
            onSave = { name, uname, g ->
                onUpdateUser(user.copy(fullName = name, username = uname, gender = g), "Profile saved.")
                showEditIdentity = false
            },
        )
    }
    if (showChangePassword) {
        ChangePasswordDialog(
            onDismiss = { showChangePassword = false },
            onSubmit = onChangePassword,
        )
    }
    if (showAppearance) {
        AppearanceDialog(
            current = uiState.displayPreferences.appearance,
            onSelect = onSetAppearance,
            onDismiss = { showAppearance = false },
        )
    }
    if (showLanguage) {
        LanguageDialog(
            current = uiState.displayPreferences.language,
            onSelect = onSetLanguage,
            onDismiss = { showLanguage = false },
        )
    }
    if (showPrivacy) {
        InfoDialog(
            "Privacy & Security",
            "All accounts, bookmarks, and preferences in this Android build are stored locally on your device using Room Database and DataStore with salted SHA-256 password hashing.",
            { showPrivacy = false },
        )
    }
    if (showHelp) {
        InfoDialog(
            "Help & Support",
            "Demo Student: student@campuslife.edu / student123\nDemo Admin: admin@campuslife.edu / admin123\n\nUse the Profile page to switch your University, Course, Branch, or Semester.",
            { showHelp = false },
        )
    }
    if (showAbout) {
        InfoDialog(
            "About Campus Life",
            "Campus Life — Study • Connect • Explore\nNative Android Kotlin + Jetpack Compose edition rewritten from the Campus-Life platform.",
            { showAbout = false },
        )
    }
    if (showDeleteConfirm) {
        AlertDialog(
            onDismissRequest = { showDeleteConfirm = false },
            title = { Text("Delete Account?") },
            text = { Text("This permanently deletes your local account, bookmarks, and notifications from this device.") },
            confirmButton = {
                Button(
                    onClick = { showDeleteConfirm = false; onDeleteAccount() },
                    colors = ButtonDefaults.buttonColors(containerColor = DangerRed),
                ) { Text("Delete") }
            },
            dismissButton = {
                TextButton(onClick = { showDeleteConfirm = false }) { Text("Cancel") }
            },
        )
    }
}

@Composable
private fun PrefSwitchRow(label: String, checked: Boolean, onCheckedChange: (Boolean) -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(label, style = MaterialTheme.typography.bodyMedium, color = DeepNavy)
        Switch(checked = checked, onCheckedChange = onCheckedChange)
    }
}

@Composable
private fun SettingRow(
    title: String,
    subtitle: String,
    icon: ImageVector,
    tint: Color = DeepNavy,
    onClick: () -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = 52.dp)
            .clip(RoundedCornerShape(12.dp))
            .clickable(onClick = onClick)
            .padding(vertical = 8.dp, horizontal = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Icon(icon, contentDescription = title, tint = tint)
        Column(modifier = Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleSmall, color = tint)
            Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MutedSlate)
        }
        Icon(Icons.Rounded.ChevronRight, contentDescription = null, tint = MutedSlate)
    }
}
