package com.example.ui.screens

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.data.model.NOTIFICATION_FILTER_TABS
import com.example.data.model.getAnnouncementCategoryLabel
import com.example.data.model.getRoleLabel
import com.example.data.model.matchesNotificationFilter
import com.example.ui.CampusUiState
import com.example.ui.Routes
import com.example.ui.components.*
import com.example.ui.theme.*
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private fun formatTimestamp(millis: Long): String {
    return runCatching {
        SimpleDateFormat("dd MMM, hh:mm a", Locale.getDefault()).format(Date(millis))
    }.getOrDefault("")
}

@Composable
fun NotificationsScreen(
    uiState: CampusUiState,
    onSetPushEnabled: (Boolean) -> Unit,
    onMarkRead: (Long) -> Unit,
    onMarkAllRead: () -> Unit,
    onDeleteNotification: (Long) -> Unit,
    onNavigate: (String) -> Unit,
    contentPadding: PaddingValues,
) {
    var activeFilter by remember { mutableStateOf("all") }

    val filteredNotifications = remember(uiState.notifications, activeFilter) {
        uiState.notifications.filter {
            matchesNotificationFilter(activeFilter, it.category, it.priority, it.isRead)
        }
    }

    val filteredAnnouncements = remember(uiState.announcements, activeFilter) {
        uiState.announcements.filter {
            activeFilter == "all" || activeFilter == "unread" ||
                matchesNotificationFilter(activeFilter, it.category, it.priority, isRead = false)
        }
    }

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
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Alerts & Notices", style = MaterialTheme.typography.headlineSmall, color = DeepNavy)
                    Text("Campus announcements, exam schedules & updates", style = MaterialTheme.typography.bodySmall, color = MutedSlate)
                }
                if (uiState.unreadNotificationCount > 0) {
                    TextButton(
                        onClick = onMarkAllRead,
                        modifier = Modifier.heightIn(min = 48.dp).testTag("mark_all_read_button"),
                    ) {
                        Text("Mark all read", color = RoyalBlue, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }

        // Summary KPI cards
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                CampusCard(
                    modifier = Modifier.weight(1f),
                    containerColor = LightBlueSoft,
                    borderColor = BorderBlue,
                ) {
                    Text("Unread Alerts", style = MaterialTheme.typography.labelSmall, color = MutedSlate)
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = uiState.unreadNotificationCount.toString(),
                        style = MaterialTheme.typography.headlineMedium,
                        color = RoyalBlue,
                    )
                }
                CampusCard(
                    modifier = Modifier.weight(1f),
                    containerColor = if (uiState.pushEnabled) AccentGreenSoft else PureWhite,
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("Push Alerts", style = MaterialTheme.typography.labelSmall, color = MutedSlate)
                            Text(
                                text = if (uiState.pushEnabled) "Active" else "Paused",
                                style = MaterialTheme.typography.titleMedium,
                                color = if (uiState.pushEnabled) AccentGreenText else DeepNavy,
                            )
                        }
                        Switch(
                            checked = uiState.pushEnabled,
                            onCheckedChange = onSetPushEnabled,
                        )
                    }
                }
            }
        }

        // Filter chips
        item {
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                NOTIFICATION_FILTER_TABS.forEach { tab ->
                    SelectablePillChip(
                        label = tab.label,
                        selected = activeFilter == tab.key,
                        onClick = { activeFilter = tab.key },
                    )
                }
            }
        }

        // Recent personal alerts
        item {
            SectionHeader(title = "Recent Alerts", subtitle = "${filteredNotifications.size} items")
        }
        if (filteredNotifications.isEmpty()) {
            item {
                CampusCard {
                    Text("You're all caught up on alerts in this category!", style = MaterialTheme.typography.bodyMedium, color = MutedSlate)
                }
            }
        } else {
            items(filteredNotifications, key = { "notif_${it.id}" }) { n ->
                CampusCard(
                    containerColor = if (n.isRead) PureWhite else LightBlueSoft,
                    borderColor = if (n.isRead) BorderBlueSoft else RoyalBlue.copy(alpha = 0.35f),
                    onClick = {
                        if (!n.isRead) onMarkRead(n.id)
                        n.announcementId?.let { onNavigate(Routes.announcementDetail(it)) }
                    },
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.weight(1f)) {
                            SoftPillBadge(
                                text = getAnnouncementCategoryLabel(n.category),
                                backgroundColor = if (n.priority == "urgent") DangerRedSoft else LightBlue,
                                contentColor = if (n.priority == "urgent") DangerRedDark else RoyalBlue,
                            )
                            if (!n.isRead) {
                                SoftPillBadge("NEW", AccentOrangeSoft, AccentOrangeDark)
                            }
                        }
                        IconButton(onClick = { onDeleteNotification(n.id) }) {
                            Icon(Icons.Outlined.Delete, contentDescription = "Delete alert", tint = MutedSlate)
                        }
                    }
                    Text(n.title, style = MaterialTheme.typography.titleSmall, color = DeepNavy)
                    Spacer(Modifier.height(2.dp))
                    Text(n.message, style = MaterialTheme.typography.bodySmall, color = MutedSlate)
                    Spacer(Modifier.height(4.dp))
                    Text(formatTimestamp(n.createdAt), style = MaterialTheme.typography.labelSmall, color = SubtleSlate)
                }
            }
        }

        // Campus announcements
        item {
            SectionHeader(title = "Campus Announcements", subtitle = "Pinned & official notices")
        }
        items(filteredAnnouncements, key = { "ann_${it.id}" }) { ann ->
            CampusCard(onClick = { onNavigate(Routes.announcementDetail(ann.id)) }) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        SoftPillBadge(
                            text = getAnnouncementCategoryLabel(ann.category),
                            backgroundColor = if (ann.priority == "urgent") DangerRedSoft else AccentIndigoSoft,
                            contentColor = if (ann.priority == "urgent") DangerRedDark else AccentIndigo,
                        )
                        if (ann.isPinned) {
                            SoftPillBadge("Pinned", AccentAmberSoft, AccentAmberDark, Icons.Rounded.PushPin)
                        }
                    }
                    Icon(Icons.Rounded.ChevronRight, contentDescription = "Read notice", tint = RoyalBlue)
                }
                Spacer(Modifier.height(6.dp))
                Text(ann.title, style = MaterialTheme.typography.titleMedium, color = DeepNavy)
                Spacer(Modifier.height(4.dp))
                Text(ann.body, style = MaterialTheme.typography.bodySmall, color = MutedSlate, maxLines = 3)
            }
        }
    }
}

@Composable
fun AnnouncementDetailScreen(
    announcementId: Long,
    uiState: CampusUiState,
    onBack: () -> Unit,
    contentPadding: PaddingValues,
) {
    val ann = uiState.announcements.firstOrNull { it.id == announcementId }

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
        item {
            TextButton(onClick = onBack, modifier = Modifier.heightIn(min = 48.dp)) {
                Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back", tint = RoyalBlue)
                Spacer(Modifier.width(6.dp))
                Text("Back to Alerts", color = RoyalBlue, fontWeight = FontWeight.Bold)
            }
        }
        if (ann == null) {
            item {
                EmptyStateCard(
                    title = "Announcement not found",
                    description = "This notice may have been removed by an administrator.",
                )
            }
        } else {
            item {
                CampusCard(contentPadding = PaddingValues(20.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        SoftPillBadge(
                            text = getAnnouncementCategoryLabel(ann.category),
                            backgroundColor = if (ann.priority == "urgent") DangerRedSoft else LightBlue,
                            contentColor = if (ann.priority == "urgent") DangerRedDark else RoyalBlue,
                        )
                        if (ann.priority == "urgent") {
                            SoftPillBadge("URGENT", DangerRedSoft, DangerRedDark, Icons.Rounded.PriorityHigh)
                        }
                        if (ann.isPinned) {
                            SoftPillBadge("Pinned", AccentAmberSoft, AccentAmberDark, Icons.Rounded.PushPin)
                        }
                    }
                    Spacer(Modifier.height(12.dp))
                    Text(ann.title, style = MaterialTheme.typography.headlineSmall, color = DeepNavy)
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = "Posted by ${getRoleLabel(ann.senderRole)} • ${formatTimestamp(ann.createdAt)}",
                        style = MaterialTheme.typography.labelSmall,
                        color = MutedSlate,
                    )
                    Spacer(Modifier.height(14.dp))
                    HorizontalDivider(color = BorderBlueSoft)
                    Spacer(Modifier.height(14.dp))
                    Text(ann.body, style = MaterialTheme.typography.bodyLarge, color = DeepNavy)
                }
            }
        }
    }
}
