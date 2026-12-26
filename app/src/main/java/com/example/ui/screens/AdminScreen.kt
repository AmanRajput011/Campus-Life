package com.example.ui.screens

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.data.local.SubjectEntity
import com.example.data.local.UserProfileEntity
import com.example.data.model.MATERIAL_TYPE_LABELS
import com.example.data.model.getRoleLabel
import com.example.data.model.isMainAdminRole
import com.example.ui.CampusUiState
import com.example.ui.components.*
import com.example.ui.theme.*

@Composable
fun AdminScreen(
    uiState: CampusUiState,
    onAddMaterial: (String, String, String, SubjectEntity, Int?, String?, String) -> Unit,
    onDeleteMaterial: (Long) -> Unit,
    onAddQuestion: (SubjectEntity, String, Int, String, Int?, String, String, String) -> Unit,
    onBulkImportQuestions: (SubjectEntity, String) -> Unit,
    onDeleteQuestion: (Long) -> Unit,
    onAddPyq: (String, SubjectEntity, String, Int, String, String) -> Unit,
    onDeletePyq: (Long) -> Unit,
    onPublishAnnouncement: (String, String, String, String, Boolean) -> Unit,
    onDeleteAnnouncement: (Long) -> Unit,
    onAddSubject: (String, String, Int, Long, Long, Long?, Long, String) -> Unit,
    onResolveReport: (Long, String) -> Unit,
    onUpdateUserRole: (UserProfileEntity, String) -> Unit,
    contentPadding: PaddingValues,
) {
    if (!uiState.isAdmin) {
        Box(modifier = Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
            EmptyStateCard(
                title = "Admin Access Required",
                description = "Sign in with an administrator account (admin@campuslife.edu / admin123) to open the Admin Console.",
            )
        }
        return
    }

    val tabs = listOf("Overview", "Materials", "Questions", "PYQs", "Notices", "Academic", "Reports", "Students")
    var activeTab by remember { mutableStateOf("Overview") }

    var showAddMaterial by remember { mutableStateOf(false) }
    var showAddQuestion by remember { mutableStateOf(false) }
    var showAddPyq by remember { mutableStateOf(false) }
    var showPublishNotice by remember { mutableStateOf(false) }
    var showAddSubject by remember { mutableStateOf(false) }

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
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Rounded.AdminPanelSettings, contentDescription = null, tint = RoyalBlue)
                    Text("Admin Console", style = MaterialTheme.typography.headlineSmall, color = DeepNavy)
                }
                Text(
                    text = "Signed in as ${getRoleLabel(uiState.activeUser?.role)} • Local Room Console",
                    style = MaterialTheme.typography.bodySmall,
                    color = MutedSlate,
                )
            }
        }

        item {
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                tabs.forEach { tab ->
                    SelectablePillChip(tab, activeTab == tab, { activeTab = tab })
                }
            }
        }

        when (activeTab) {
            "Overview" -> {
                item {
                    val openReports = uiState.reports.count { it.status == "open" }
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            KpiCard("Students", uiState.allUsers.size.toString(), RoyalBlue, Modifier.weight(1f))
                            KpiCard("Materials", uiState.materials.size.toString(), AccentIndigo, Modifier.weight(1f))
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            KpiCard("Questions", uiState.questions.size.toString(), AccentAmberDark, Modifier.weight(1f))
                            KpiCard("PYQs", uiState.pyqs.size.toString(), AccentGreenText, Modifier.weight(1f))
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            KpiCard("Notices", uiState.announcements.size.toString(), DeepNavy, Modifier.weight(1f))
                            KpiCard("Open Reports", openReports.toString(), if (openReports > 0) DangerRed else AccentGreenText, Modifier.weight(1f))
                        }
                    }
                }
            }
            "Materials" -> {
                item {
                    PrimaryGradientButton("Publish New Material", onClick = { showAddMaterial = true }, leadingIcon = Icons.Rounded.Add)
                }
                items(uiState.materials, key = { it.id }) { m ->
                    AdminRowCard(
                        badge = MATERIAL_TYPE_LABELS[m.materialType] ?: m.materialType,
                        title = m.title,
                        subtitle = "${m.subjectCode} • ${m.downloadCount} downloads",
                        onDelete = { onDeleteMaterial(m.id) },
                    )
                }
            }
            "Questions" -> {
                item {
                    PrimaryGradientButton("Add / Bulk Import Questions", onClick = { showAddQuestion = true }, leadingIcon = Icons.Rounded.Add)
                }
                items(uiState.questions, key = { it.id }) { q ->
                    AdminRowCard(
                        badge = "${q.marks} Marks • ${q.subjectCode}",
                        title = q.questionText,
                        subtitle = "Difficulty: ${q.difficulty}",
                        onDelete = { onDeleteQuestion(q.id) },
                    )
                }
            }
            "PYQs" -> {
                item {
                    PrimaryGradientButton("Add PUT / External Paper", onClick = { showAddPyq = true }, leadingIcon = Icons.Rounded.Add)
                }
                items(uiState.pyqs, key = { it.id }) { p ->
                    AdminRowCard(
                        badge = "${p.examTypeCode} • ${p.examYear}",
                        title = p.title,
                        subtitle = "${p.subjectCode} • ${p.academicSession}",
                        onDelete = { onDeletePyq(p.id) },
                    )
                }
            }
            "Notices" -> {
                item {
                    PrimaryGradientButton("Publish Announcement", onClick = { showPublishNotice = true }, leadingIcon = Icons.Rounded.Campaign)
                }
                items(uiState.announcements, key = { it.id }) { a ->
                    AdminRowCard(
                        badge = if (a.priority == "urgent") "URGENT" else a.category,
                        title = a.title,
                        subtitle = a.body.take(80),
                        onDelete = { onDeleteAnnouncement(a.id) },
                    )
                }
            }
            "Academic" -> {
                item {
                    PrimaryGradientButton("Add Subject", onClick = { showAddSubject = true }, leadingIcon = Icons.Rounded.Add)
                }
                items(uiState.subjects, key = { it.id }) { s ->
                    CampusCard(contentPadding = PaddingValues(14.dp)) {
                        SoftPillBadge(s.code)
                        Spacer(Modifier.height(4.dp))
                        Text(s.name, style = MaterialTheme.typography.titleSmall, color = DeepNavy)
                        Text("${s.credits} credits • ${s.description}", style = MaterialTheme.typography.bodySmall, color = MutedSlate)
                    }
                }
            }
            "Reports" -> {
                if (uiState.reports.isEmpty()) {
                    item { EmptyStateCard("No content reports", "Student reports submitted from the reader will appear here.") }
                } else {
                    items(uiState.reports, key = { it.id }) { r ->
                        CampusCard(contentPadding = PaddingValues(14.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                SoftPillBadge(r.itemType.uppercase())
                                SoftPillBadge(
                                    r.status.uppercase(),
                                    backgroundColor = if (r.status == "open") AccentOrangeSoft else AccentGreenSoft,
                                    contentColor = if (r.status == "open") AccentOrangeDark else AccentGreenText,
                                )
                            }
                            Spacer(Modifier.height(6.dp))
                            Text(r.itemTitle, style = MaterialTheme.typography.titleSmall, color = DeepNavy)
                            Text("By ${r.reporterName}: ${r.reason}", style = MaterialTheme.typography.bodySmall, color = MutedSlate)
                            if (r.status == "open") {
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    TextButton(onClick = { onResolveReport(r.id, "resolved") }, modifier = Modifier.heightIn(min = 48.dp)) {
                                        Text("Resolve", color = AccentGreenText, fontWeight = FontWeight.Bold)
                                    }
                                    TextButton(onClick = { onResolveReport(r.id, "dismissed") }, modifier = Modifier.heightIn(min = 48.dp)) {
                                        Text("Dismiss", color = MutedSlate)
                                    }
                                }
                            }
                        }
                    }
                }
            }
            "Students" -> {
                val canEditRoles = isMainAdminRole(uiState.activeUser?.role)
                items(uiState.allUsers, key = { it.id }) { u ->
                    CampusCard(contentPadding = PaddingValues(14.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(u.fullName, style = MaterialTheme.typography.titleSmall, color = DeepNavy)
                                Text(u.email, style = MaterialTheme.typography.bodySmall, color = MutedSlate)
                            }
                            SoftPillBadge(getRoleLabel(u.role))
                        }
                        if (canEditRoles && u.id != uiState.activeUser?.id) {
                            Spacer(Modifier.height(8.dp))
                            CompactDropdownSelector(
                                label = "Role",
                                selectedLabel = getRoleLabel(u.role),
                                options = listOf("student", "assistant_admin", "vice_admin"),
                                optionLabel = { getRoleLabel(it) },
                                onSelect = { onUpdateUserRole(u, it) },
                            )
                        }
                    }
                }
            }
        }
    }

    if (showAddMaterial) {
        AddMaterialDialog(uiState, { showAddMaterial = false }, onAddMaterial)
    }
    if (showAddQuestion) {
        AddQuestionDialog(uiState, { showAddQuestion = false }, onAddQuestion, onBulkImportQuestions)
    }
    if (showAddPyq) {
        AddPyqDialog(uiState, { showAddPyq = false }, onAddPyq)
    }
    if (showPublishNotice) {
        PublishAnnouncementDialog({ showPublishNotice = false }, onPublishAnnouncement)
    }
    if (showAddSubject) {
        AddSubjectDialog(uiState, { showAddSubject = false }, onAddSubject)
    }
}

@Composable
private fun KpiCard(label: String, value: String, color: androidx.compose.ui.graphics.Color, modifier: Modifier = Modifier) {
    CampusCard(modifier = modifier, contentPadding = PaddingValues(16.dp)) {
        Text(label, style = MaterialTheme.typography.labelSmall, color = MutedSlate)
        Spacer(Modifier.height(4.dp))
        Text(value, style = MaterialTheme.typography.headlineMedium, color = color)
    }
}

@Composable
private fun AdminRowCard(
    badge: String,
    title: String,
    subtitle: String,
    onDelete: () -> Unit,
) {
    CampusCard(contentPadding = PaddingValues(14.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                SoftPillBadge(badge)
                Text(title, style = MaterialTheme.typography.titleSmall, color = DeepNavy)
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MutedSlate)
            }
            IconButton(onClick = onDelete) {
                Icon(Icons.Outlined.Delete, contentDescription = "Delete item", tint = DangerRed)
            }
        }
    }
}
