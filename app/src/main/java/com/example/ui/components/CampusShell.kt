package com.example.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.ui.CampusUiState
import com.example.ui.Routes
import com.example.ui.theme.*

data class NavDestination(
    val route: String,
    val label: String,
    val icon: ImageVector,
    val selectedIcon: ImageVector,
    val badgeCount: Int = 0,
)

private sealed class QuickSearchResult(
    val title: String,
    val subtitle: String,
    val badge: String,
    val route: String,
) {
    class SubjectHit(title: String, subtitle: String) : QuickSearchResult(title, subtitle, "Subject", Routes.SUBJECTS)
    class MaterialHit(title: String, subtitle: String) : QuickSearchResult(title, subtitle, "Material", Routes.MATERIALS)
    class PyqHit(title: String, subtitle: String) : QuickSearchResult(title, subtitle, "PYQ", Routes.PYQS)
    class QuestionHit(title: String, subtitle: String) : QuickSearchResult(title, subtitle, "Question", Routes.QUESTIONS)
}

@Composable
fun CampusShell(
    uiState: CampusUiState,
    currentRoute: String,
    onNavigate: (String) -> Unit,
    onLogout: () -> Unit,
    snackbarHostState: SnackbarHostState,
    content: @Composable (PaddingValues) -> Unit,
) {
    var searchExpanded by remember { mutableStateOf(false) }
    var searchQuery by remember { mutableStateOf("") }
    var menuExpanded by remember { mutableStateOf(false) }

    val navItems = remember(uiState.unreadNotificationCount) {
        listOf(
            NavDestination(Routes.DASHBOARD, "Home", Icons.Outlined.Home, Icons.Rounded.Home),
            NavDestination(Routes.MATERIALS, "Study", Icons.Outlined.MenuBook, Icons.Rounded.MenuBook),
            NavDestination(Routes.EXAMS, "Exams", Icons.Outlined.EventNote, Icons.Rounded.EventNote),
            NavDestination(
                Routes.NOTIFICATIONS,
                "Alerts",
                Icons.Outlined.Notifications,
                Icons.Rounded.Notifications,
                badgeCount = uiState.unreadNotificationCount,
            ),
            NavDestination(Routes.PROFILE, "Profile", Icons.Outlined.Person, Icons.Rounded.Person),
        )
    }

    val searchResults = remember(searchQuery, uiState.subjects, uiState.materials, uiState.pyqs, uiState.questions) {
        val q = searchQuery.trim().lowercase()
        if (q.length < 2) emptyList()
        else {
            buildList {
                uiState.subjects
                    .filter { it.name.lowercase().contains(q) || it.code.lowercase().contains(q) }
                    .take(3)
                    .forEach { add(QuickSearchResult.SubjectHit(it.name, it.code)) }
                uiState.materials
                    .filter { it.title.lowercase().contains(q) || it.subjectCode.lowercase().contains(q) }
                    .take(3)
                    .forEach { add(QuickSearchResult.MaterialHit(it.title, it.subjectCode)) }
                uiState.pyqs
                    .filter { it.title.lowercase().contains(q) || it.subjectCode.lowercase().contains(q) }
                    .take(2)
                    .forEach { add(QuickSearchResult.PyqHit(it.title, "${it.subjectCode} • ${it.examYear}")) }
                uiState.questions
                    .filter { it.questionText.lowercase().contains(q) || it.subjectCode.lowercase().contains(q) }
                    .take(2)
                    .forEach { add(QuickSearchResult.QuestionHit(it.questionText, "${it.subjectCode} • ${it.marks}M")) }
            }
        }
    }

    val isSelected: (NavDestination) -> Boolean = { dest ->
        when (dest.route) {
            Routes.MATERIALS -> currentRoute in setOf(Routes.MATERIALS, Routes.SYLLABUS, Routes.SUBJECTS)
            Routes.EXAMS -> currentRoute in setOf(Routes.EXAMS, Routes.PYQS, Routes.QUESTIONS)
            Routes.NOTIFICATIONS -> currentRoute == Routes.NOTIFICATIONS || currentRoute.startsWith("announcement/")
            else -> currentRoute == dest.route
        }
    }

    BoxWithConstraints(modifier = Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        val useRail = maxWidth >= 840.dp

        Row(modifier = Modifier.fillMaxSize()) {
            if (useRail) {
                NavigationRail(
                    containerColor = PureWhite,
                    header = {
                        Box(modifier = Modifier.padding(vertical = 12.dp)) {
                            BrandLogo(size = 38.dp, showWordmark = false)
                        }
                    },
                    modifier = Modifier.fillMaxHeight().statusBarsPadding(),
                ) {
                    Spacer(Modifier.height(8.dp))
                    navItems.forEach { dest ->
                        val selected = isSelected(dest)
                        NavigationRailItem(
                            selected = selected,
                            onClick = { onNavigate(dest.route) },
                            icon = {
                                BadgedBox(
                                    badge = {
                                        if (dest.badgeCount > 0) {
                                            Badge(containerColor = DangerRed) {
                                                Text(dest.badgeCount.coerceAtMost(99).toString())
                                            }
                                        }
                                    },
                                ) {
                                    Icon(
                                        imageVector = if (selected) dest.selectedIcon else dest.icon,
                                        contentDescription = dest.label,
                                    )
                                }
                            },
                            label = { Text(dest.label) },
                            colors = NavigationRailItemDefaults.colors(
                                selectedIconColor = RoyalBlue,
                                selectedTextColor = RoyalBlue,
                                indicatorColor = LightBlue,
                                unselectedIconColor = MutedSlate,
                                unselectedTextColor = MutedSlate,
                            ),
                        )
                    }
                    if (uiState.isAdmin) {
                        Spacer(Modifier.height(8.dp))
                        NavigationRailItem(
                            selected = currentRoute == Routes.ADMIN,
                            onClick = { onNavigate(Routes.ADMIN) },
                            icon = { Icon(Icons.Rounded.AdminPanelSettings, contentDescription = "Admin Console") },
                            label = { Text("Admin") },
                        )
                    }
                }
                VerticalDivider(color = BorderBlueSoft)
            }

            Scaffold(
                containerColor = MaterialTheme.colorScheme.background,
                snackbarHost = { SnackbarHost(snackbarHostState) },
                contentWindowInsets = WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal),
                topBar = {
                    Surface(
                        color = PureWhite,
                        shadowElevation = 2.dp,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(modifier = Modifier.statusBarsPadding()) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 14.dp, vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                BrandLogo(
                                    size = 38.dp,
                                    subtitle = uiState.collegeLabel,
                                    modifier = Modifier
                                        .weight(1f)
                                        .clickable { onNavigate(Routes.DASHBOARD) },
                                )
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    IconButton(
                                        onClick = {
                                            searchExpanded = !searchExpanded
                                            if (!searchExpanded) searchQuery = ""
                                        },
                                        modifier = Modifier.testTag("topbar_search_button"),
                                    ) {
                                        Icon(
                                            imageVector = if (searchExpanded) Icons.Rounded.Close else Icons.Rounded.Search,
                                            contentDescription = "Search campus content",
                                            tint = DeepNavy,
                                        )
                                    }
                                    IconButton(
                                        onClick = { onNavigate(Routes.NOTIFICATIONS) },
                                        modifier = Modifier.testTag("topbar_notifications_button"),
                                    ) {
                                        BadgedBox(
                                            badge = {
                                                if (uiState.unreadNotificationCount > 0) {
                                                    Badge(containerColor = DangerRed) {
                                                        Text(uiState.unreadNotificationCount.coerceAtMost(99).toString())
                                                    }
                                                }
                                            },
                                        ) {
                                            Icon(
                                                imageVector = Icons.Outlined.Notifications,
                                                contentDescription = "Notifications",
                                                tint = DeepNavy,
                                            )
                                        }
                                    }
                                    if (uiState.isAdmin) {
                                        IconButton(
                                            onClick = { onNavigate(Routes.ADMIN) },
                                            modifier = Modifier.testTag("topbar_admin_button"),
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.AdminPanelSettings,
                                                contentDescription = "Admin Console",
                                                tint = RoyalBlue,
                                            )
                                        }
                                    }
                                    Box {
                                        IconButton(
                                            onClick = { menuExpanded = true },
                                            modifier = Modifier.testTag("topbar_menu_button"),
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.MoreVert,
                                                contentDescription = "More options",
                                                tint = DeepNavy,
                                            )
                                        }
                                        DropdownMenu(
                                            expanded = menuExpanded,
                                            onDismissRequest = { menuExpanded = false },
                                        ) {
                                            DropdownMenuItem(
                                                text = { Text("Saved & Bookmarks") },
                                                leadingIcon = { Icon(Icons.Outlined.Bookmarks, null) },
                                                onClick = {
                                                    menuExpanded = false
                                                    onNavigate(Routes.SAVED)
                                                },
                                            )
                                            DropdownMenuItem(
                                                text = { Text("Subjects & Units") },
                                                leadingIcon = { Icon(Icons.Outlined.AutoStories, null) },
                                                onClick = {
                                                    menuExpanded = false
                                                    onNavigate(Routes.SUBJECTS)
                                                },
                                            )
                                            DropdownMenuItem(
                                                text = { Text("Syllabus") },
                                                leadingIcon = { Icon(Icons.Outlined.MenuBook, null) },
                                                onClick = {
                                                    menuExpanded = false
                                                    onNavigate(Routes.SYLLABUS)
                                                },
                                            )
                                            DropdownMenuItem(
                                                text = { Text("Profile & Settings") },
                                                leadingIcon = { Icon(Icons.Outlined.Settings, null) },
                                                onClick = {
                                                    menuExpanded = false
                                                    onNavigate(Routes.PROFILE)
                                                },
                                            )
                                            if (uiState.isAdmin) {
                                                DropdownMenuItem(
                                                    text = { Text("Admin Console") },
                                                    leadingIcon = { Icon(Icons.Rounded.AdminPanelSettings, null, tint = RoyalBlue) },
                                                    onClick = {
                                                        menuExpanded = false
                                                        onNavigate(Routes.ADMIN)
                                                    },
                                                )
                                            }
                                            HorizontalDivider()
                                            DropdownMenuItem(
                                                text = { Text("Log Out", color = DangerRed) },
                                                leadingIcon = { Icon(Icons.Rounded.Logout, null, tint = DangerRed) },
                                                onClick = {
                                                    menuExpanded = false
                                                    onLogout()
                                                },
                                            )
                                        }
                                    }
                                }
                            }

                            AnimatedVisibility(visible = searchExpanded) {
                                Column(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(start = 14.dp, end = 14.dp, bottom = 12.dp),
                                    verticalArrangement = Arrangement.spacedBy(8.dp),
                                ) {
                                    OutlinedTextField(
                                        value = searchQuery,
                                        onValueChange = { searchQuery = it },
                                        placeholder = { Text("Search subjects, notes, PYQs, questions...") },
                                        leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null, tint = RoyalBlue) },
                                        singleLine = true,
                                        shape = RoundedCornerShape(16.dp),
                                        colors = OutlinedTextFieldDefaults.colors(
                                            focusedContainerColor = LightBlueSoft,
                                            unfocusedContainerColor = LightBlueSoft,
                                            focusedBorderColor = RoyalBlue,
                                            unfocusedBorderColor = BorderBlue,
                                        ),
                                        modifier = Modifier.fillMaxWidth().testTag("global_search_input"),
                                    )
                                    if (searchResults.isNotEmpty()) {
                                        Surface(
                                            shape = RoundedCornerShape(16.dp),
                                            color = PureWhite,
                                            border = BorderStroke(1.dp, BorderBlue),
                                            shadowElevation = 4.dp,
                                            modifier = Modifier.fillMaxWidth(),
                                        ) {
                                            Column {
                                                searchResults.forEachIndexed { index, hit ->
                                                    Row(
                                                        modifier = Modifier
                                                            .fillMaxWidth()
                                                            .clickable {
                                                                searchExpanded = false
                                                                searchQuery = ""
                                                                onNavigate(hit.route)
                                                            }
                                                            .padding(horizontal = 14.dp, vertical = 10.dp),
                                                        verticalAlignment = Alignment.CenterVertically,
                                                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                                                    ) {
                                                        Column(modifier = Modifier.weight(1f)) {
                                                            Text(
                                                                text = hit.title,
                                                                style = MaterialTheme.typography.titleSmall,
                                                                color = DeepNavy,
                                                                maxLines = 1,
                                                                overflow = TextOverflow.Ellipsis,
                                                            )
                                                            Text(
                                                                text = hit.subtitle,
                                                                style = MaterialTheme.typography.bodySmall,
                                                                color = MutedSlate,
                                                                maxLines = 1,
                                                            )
                                                        }
                                                        SoftPillBadge(text = hit.badge)
                                                    }
                                                    if (index < searchResults.lastIndex) {
                                                        HorizontalDivider(color = BorderBlueSoft)
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                            HorizontalDivider(color = BorderBlueSoft)
                        }
                    }
                },
                bottomBar = {
                    if (!useRail) {
                        Surface(
                            color = PureWhite,
                            shadowElevation = 8.dp,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Column {
                                HorizontalDivider(color = BorderBlueSoft)
                                NavigationBar(
                                    containerColor = PureWhite,
                                    tonalElevation = 0.dp,
                                    windowInsets = WindowInsets.navigationBars,
                                ) {
                                    navItems.forEach { dest ->
                                        val selected = isSelected(dest)
                                        NavigationBarItem(
                                            selected = selected,
                                            onClick = { onNavigate(dest.route) },
                                            modifier = Modifier.testTag("bottom_nav_${dest.label.lowercase()}"),
                                            icon = {
                                                BadgedBox(
                                                    badge = {
                                                        if (dest.badgeCount > 0) {
                                                            Badge(containerColor = DangerRed) {
                                                                Text(
                                                                    dest.badgeCount.coerceAtMost(99).toString(),
                                                                    fontSize = 10.sp,
                                                                    fontWeight = FontWeight.Bold,
                                                                )
                                                            }
                                                        }
                                                    },
                                                ) {
                                                    Icon(
                                                        imageVector = if (selected) dest.selectedIcon else dest.icon,
                                                        contentDescription = dest.label,
                                                    )
                                                }
                                            },
                                            label = {
                                                Text(
                                                    text = dest.label,
                                                    style = MaterialTheme.typography.labelSmall,
                                                    maxLines = 1,
                                                )
                                            },
                                            colors = NavigationBarItemDefaults.colors(
                                                selectedIconColor = RoyalBlue,
                                                selectedTextColor = RoyalBlue,
                                                indicatorColor = LightBlue,
                                                unselectedIconColor = MutedSlate,
                                                unselectedTextColor = MutedSlate,
                                            ),
                                        )
                                    }
                                }
                            }
                        }
                    }
                },
                content = content,
            )
        }
    }
}
