package com.example.ui.screens

import androidx.compose.foundation.BorderStroke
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.model.getAnnouncementCategoryLabel
import com.example.data.model.welcomeAvatarRes
import com.example.ui.CampusUiState
import com.example.ui.Routes
import com.example.ui.components.*
import com.example.ui.theme.*
import java.time.LocalDate
import java.time.temporal.ChronoUnit

private data class QuickShortcut(
    val label: String,
    val subtitle: String,
    val icon: ImageVector,
    val bgColor: Color,
    val tintColor: Color,
    val onClick: () -> Unit,
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DashboardScreen(
    uiState: CampusUiState,
    onNavigate: (String) -> Unit,
    onOpenRecent: (String, Long) -> Unit,
    contentPadding: PaddingValues,
) {
    val user = uiState.activeUser
    val firstName = user?.fullName?.trim()?.substringBefore(" ")?.ifEmpty { "Student" } ?: "Student"
    var showMoreSheet by remember { mutableStateOf(false) }

    val nextExam = remember(uiState.examCoverage) {
        val today = LocalDate.now()
        uiState.examCoverage
            .mapNotNull { exam ->
                val date = exam.examDate?.let { runCatching { LocalDate.parse(it) }.getOrNull() }
                if (date != null && !date.isBefore(today)) exam to date else null
            }
            .minByOrNull { it.second }
    }

    val shortcuts = listOf(
        QuickShortcut("Notes & Materials", "PDFs, unit notes", Icons.Rounded.Description, LightBlue, RoyalBlue) { onNavigate(Routes.MATERIALS) },
        QuickShortcut("Exam Hub", "PUT & External", Icons.Rounded.EventNote, AccentIndigoSoft, AccentIndigo) { onNavigate(Routes.EXAMS) },
        QuickShortcut("Important Questions", "2 & 7 Marks", Icons.Rounded.Quiz, AccentAmberSoft, AccentAmberDark) { onNavigate(Routes.QUESTIONS) },
        QuickShortcut("Previous Papers", "PYQs Archive", Icons.Rounded.HistoryEdu, AccentGreenSoft, AccentGreenText) { onNavigate(Routes.PYQS) },
        QuickShortcut("College Events", "Campus notices", Icons.Rounded.Campaign, AccentOrangeSoft, AccentOrangeDark) { onNavigate(Routes.NOTIFICATIONS) },
        QuickShortcut("More Options", "Syllabus & tools", Icons.Rounded.GridView, LightBlueSoft, DeepNavy) { showMoreSheet = true },
    )

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(
            start = 16.dp,
            end = 16.dp,
            top = contentPadding.calculateTopPadding() + 14.dp,
            bottom = contentPadding.calculateBottomPadding() + 24.dp,
        ),
        verticalArrangement = Arrangement.spacedBy(18.dp),
    ) {
        // Royal blue welcome banner
        item {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(24.dp))
                    .background(
                        Brush.linearGradient(
                            listOf(RoyalBlueBright, RoyalBlue, RoyalBlueDark),
                        ),
                    )
                    .padding(18.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        SoftPillBadge(
                            text = uiState.academicLine,
                            backgroundColor = PureWhite.copy(alpha = 0.2f),
                            contentColor = PureWhite,
                            icon = Icons.Rounded.School,
                        )
                        Text(
                            text = "Hey, $firstName!",
                            fontFamily = FredokaFontFamily,
                            fontWeight = FontWeight.Bold,
                            fontSize = 24.sp,
                            color = PureWhite,
                        )
                        Text(
                            text = "Ready to ace your upcoming semester exams?",
                            style = MaterialTheme.typography.bodySmall,
                            color = PureWhite.copy(alpha = 0.9f),
                        )
                        Spacer(Modifier.height(2.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Surface(
                                onClick = { onNavigate(Routes.SYLLABUS) },
                                shape = RoundedCornerShape(12.dp),
                                color = AccentYellow,
                                modifier = Modifier.heightIn(min = 48.dp).testTag("banner_syllabus_button"),
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                                ) {
                                    Icon(Icons.Rounded.MenuBook, contentDescription = null, tint = DeepNavy, modifier = Modifier.size(16.dp))
                                    Text("Syllabus", style = MaterialTheme.typography.labelLarge, color = DeepNavy)
                                }
                            }
                            Surface(
                                onClick = { onNavigate(Routes.SAVED) },
                                shape = RoundedCornerShape(12.dp),
                                color = PureWhite.copy(alpha = 0.2f),
                                modifier = Modifier.heightIn(min = 48.dp),
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                                ) {
                                    Icon(Icons.Rounded.Bookmark, contentDescription = null, tint = PureWhite, modifier = Modifier.size(16.dp))
                                    Text("Saved", style = MaterialTheme.typography.labelLarge, color = PureWhite)
                                }
                            }
                        }
                    }
                    Image(
                        painter = painterResource(welcomeAvatarRes(user?.gender)),
                        contentDescription = "Welcome student avatar",
                        contentScale = ContentScale.Crop,
                        modifier = Modifier
                            .size(90.dp)
                            .clip(RoundedCornerShape(22.dp))
                            .background(PureWhite.copy(alpha = 0.16f)),
                    )
                }
            }
        }

        // Quick Access 2x3 grid
        item {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                SectionHeader(title = "Quick Access", subtitle = "Jump straight to study tools")
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    shortcuts.chunked(2).forEach { rowItems ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            rowItems.forEach { item ->
                                CampusCard(
                                    onClick = item.onClick,
                                    modifier = Modifier.weight(1f).testTag("shortcut_${item.label.lowercase().replace(" ", "_")}"),
                                    contentPadding = PaddingValues(14.dp),
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .size(42.dp)
                                                .clip(RoundedCornerShape(12.dp))
                                                .background(item.bgColor),
                                            contentAlignment = Alignment.Center,
                                        ) {
                                            Icon(item.icon, contentDescription = item.label, tint = item.tintColor)
                                        }
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(
                                                text = item.label,
                                                style = MaterialTheme.typography.titleSmall,
                                                color = DeepNavy,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis,
                                            )
                                            Text(
                                                text = item.subtitle,
                                                style = MaterialTheme.typography.bodySmall,
                                                color = MutedSlate,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis,
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // Nearest upcoming exam
        if (nextExam != null) {
            item {
                val (exam, date) = nextExam
                val daysLeft = ChronoUnit.DAYS.between(LocalDate.now(), date).toInt()
                val countdown = when (daysLeft) {
                    0 -> "Today"
                    1 -> "Tomorrow"
                    else -> "In $daysLeft days"
                }
                val examType = uiState.examinationTypes.firstOrNull { it.id == exam.examinationTypeId }
                CampusCard(
                    onClick = { onNavigate(Routes.EXAMS) },
                    containerColor = AccentAmberSoft,
                    borderColor = AccentYellow.copy(alpha = 0.7f),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                SoftPillBadge(
                                    text = examType?.code ?: "EXAM",
                                    backgroundColor = AccentOrangeSoft,
                                    contentColor = AccentOrangeDark,
                                )
                                SoftPillBadge(
                                    text = countdown,
                                    backgroundColor = PureWhite,
                                    contentColor = DeepNavy,
                                    icon = Icons.Rounded.Schedule,
                                )
                            }
                            Text(
                                text = "Next Exam: ${exam.subjectName}",
                                style = MaterialTheme.typography.titleMedium,
                                color = DeepNavy,
                            )
                            Text(
                                text = "${exam.subjectCode} • ${exam.examDate ?: "TBA"}${exam.examTime?.let { " at $it" } ?: ""}",
                                style = MaterialTheme.typography.bodySmall,
                                color = WarningText,
                            )
                        }
                        Icon(Icons.Rounded.ChevronRight, contentDescription = "Open Exam Hub", tint = WarningText)
                    }
                }
            }
        }

        // Latest Announcements (up to 3)
        item {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                SectionHeader(
                    title = "Latest Announcements",
                    actionText = "View all",
                    onAction = { onNavigate(Routes.NOTIFICATIONS) },
                )
                val topNotices = uiState.announcements.take(3)
                if (topNotices.isEmpty()) {
                    CampusCard {
                        Text("No announcements yet.", style = MaterialTheme.typography.bodyMedium, color = MutedSlate)
                    }
                } else {
                    topNotices.forEach { notice ->
                        CampusCard(
                            onClick = { onNavigate(Routes.announcementDetail(notice.id)) },
                            contentPadding = PaddingValues(14.dp),
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                SoftPillBadge(
                                    text = getAnnouncementCategoryLabel(notice.category),
                                    backgroundColor = if (notice.priority == "urgent") DangerRedSoft else LightBlue,
                                    contentColor = if (notice.priority == "urgent") DangerRedDark else RoyalBlue,
                                )
                                if (notice.isPinned) {
                                    Icon(Icons.Rounded.PushPin, contentDescription = "Pinned", tint = AccentAmberDark, modifier = Modifier.size(16.dp))
                                }
                            }
                            Spacer(Modifier.height(6.dp))
                            Text(
                                text = notice.title,
                                style = MaterialTheme.typography.titleSmall,
                                color = DeepNavy,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Spacer(Modifier.height(2.dp))
                            Text(
                                text = notice.body,
                                style = MaterialTheme.typography.bodySmall,
                                color = MutedSlate,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                }
            }
        }

        // Continue Studying
        val recent = uiState.recentlyViewed.take(3)
        if (recent.isNotEmpty()) {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    SectionHeader(
                        title = "Continue Studying",
                        subtitle = "Recently opened materials & papers",
                        actionText = "Saved",
                        onAction = { onNavigate(Routes.SAVED) },
                    )
                    recent.forEach { item ->
                        CampusCard(
                            onClick = { onOpenRecent(item.itemType, item.itemId) },
                            contentPadding = PaddingValues(14.dp),
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(40.dp)
                                        .clip(RoundedCornerShape(12.dp))
                                        .background(if (item.itemType == "pyq") AccentGreenSoft else LightBlue),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    Icon(
                                        imageVector = if (item.itemType == "pyq") Icons.Rounded.HistoryEdu else Icons.Rounded.Description,
                                        contentDescription = null,
                                        tint = if (item.itemType == "pyq") AccentGreenText else RoyalBlue,
                                    )
                                }
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(item.title, style = MaterialTheme.typography.titleSmall, color = DeepNavy, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text(
                                        text = "${item.subjectCode.ifBlank { item.itemType.uppercase() }} • ${item.itemType.uppercase()}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MutedSlate,
                                    )
                                }
                                Icon(Icons.Rounded.PlayArrow, contentDescription = "Resume", tint = RoyalBlue)
                            }
                        }
                    }
                }
            }
        }
    }

    if (showMoreSheet) {
        ModalBottomSheet(
            onDismissRequest = { showMoreSheet = false },
            containerColor = PureWhite,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .navigationBarsPadding()
                    .padding(horizontal = 20.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Text("More Campus Tools", style = MaterialTheme.typography.titleLarge, color = DeepNavy)
                Spacer(Modifier.height(6.dp))
                SheetToolRow("Syllabus Tracker", "Course & semester-wise syllabus PDFs", Icons.Rounded.MenuBook) {
                    showMoreSheet = false; onNavigate(Routes.SYLLABUS)
                }
                SheetToolRow("Subjects & Units", "Browse syllabus topics and credits", Icons.Rounded.AutoStories) {
                    showMoreSheet = false; onNavigate(Routes.SUBJECTS)
                }
                SheetToolRow("Saved & Bookmarks", "Offline notes, questions & history", Icons.Rounded.Bookmarks) {
                    showMoreSheet = false; onNavigate(Routes.SAVED)
                }
                SheetToolRow("Profile & Settings", "Academic scope, language & appearance", Icons.Rounded.Person) {
                    showMoreSheet = false; onNavigate(Routes.PROFILE)
                }
                if (uiState.isAdmin) {
                    SheetToolRow("Admin Console", "Manage syllabus, questions, notices & reports", Icons.Rounded.AdminPanelSettings, RoyalBlue) {
                        showMoreSheet = false; onNavigate(Routes.ADMIN)
                    }
                }
                Spacer(Modifier.height(12.dp))
            }
        }
    }
}

@Composable
private fun SheetToolRow(
    title: String,
    subtitle: String,
    icon: ImageVector,
    tint: Color = DeepNavy,
    onClick: () -> Unit,
) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(14.dp),
        color = LightBlueSoft,
        modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Icon(icon, contentDescription = title, tint = tint)
            Column(modifier = Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.titleSmall, color = DeepNavy)
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MutedSlate)
            }
            Icon(Icons.Rounded.ChevronRight, contentDescription = null, tint = MutedSlate)
        }
    }
}
