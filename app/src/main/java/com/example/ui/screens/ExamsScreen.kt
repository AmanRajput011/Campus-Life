package com.example.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.data.local.PyqEntity
import com.example.data.model.APPROVED_EXAM_CODES
import com.example.ui.CampusUiState
import com.example.ui.components.*
import com.example.ui.theme.*
import java.time.LocalDate
import java.time.temporal.ChronoUnit

@Composable
fun ExamsScreen(
    uiState: CampusUiState,
    onOpenPyq: (PyqEntity) -> Unit,
    onDownloadPyq: (Long, String) -> Unit,
    contentPadding: PaddingValues,
) {
    var activeExamCode by remember { mutableStateOf(APPROVED_EXAM_CODES.first()) } // Strictly PUT | EXTERNAL
    var search by remember { mutableStateOf("") }
    var selectedSubjectId by remember { mutableStateOf<Long?>(null) }

    val activeExamType = uiState.examinationTypes.firstOrNull { it.code == activeExamCode }
    val matchingPapers = remember(uiState.pyqs, activeExamCode, search, selectedSubjectId) {
        val q = search.trim().lowercase()
        uiState.pyqs
            .filter { it.examTypeCode == activeExamCode }
            .filter { selectedSubjectId == null || it.subjectId == selectedSubjectId }
            .filter { q.isEmpty() || it.title.lowercase().contains(q) || it.subjectCode.lowercase().contains(q) }
    }
    val matchingSchedule = remember(uiState.examCoverage, activeExamType) {
        if (activeExamType == null) emptyList()
        else uiState.examCoverage.filter { it.examinationTypeId == activeExamType.id }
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
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("Exam Hub", style = MaterialTheme.typography.headlineSmall, color = DeepNavy)
                Text("PUT & External Semester exam papers and schedules", style = MaterialTheme.typography.bodySmall, color = MutedSlate)
            }
        }

        // Strict PUT / EXTERNAL segmented tabs
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                SelectablePillChip(
                    label = "PUT Papers",
                    selected = activeExamCode == "PUT",
                    onClick = { activeExamCode = "PUT" },
                    modifier = Modifier.weight(1f).testTag("exam_tab_put"),
                )
                SelectablePillChip(
                    label = "External Exam",
                    selected = activeExamCode == "EXTERNAL",
                    onClick = { activeExamCode = "EXTERNAL" },
                    modifier = Modifier.weight(1f).testTag("exam_tab_external"),
                )
            }
        }

        // Summary KPI card
        item {
            CampusCard(containerColor = LightBlueSoft, borderColor = BorderBlue) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(
                            text = if (activeExamCode == "PUT") "Pre-University Test (PUT)" else "External Semester Examination",
                            style = MaterialTheme.typography.titleMedium,
                            color = DeepNavy,
                        )
                        Text(
                            text = "${matchingPapers.size} papers • ${matchingSchedule.size} scheduled exams",
                            style = MaterialTheme.typography.bodySmall,
                            color = MutedSlate,
                        )
                    }
                    SoftPillBadge(
                        text = activeExamCode,
                        backgroundColor = AccentOrangeSoft,
                        contentColor = AccentOrangeDark,
                    )
                }
            }
        }

        // Upcoming schedule section
        if (matchingSchedule.isNotEmpty()) {
            item {
                SectionHeader(title = "Examination Schedule", subtitle = "Dates, timings & instructions")
            }
            items(matchingSchedule, key = { "sched_${it.id}" }) { sched ->
                val date = sched.examDate?.let { runCatching { LocalDate.parse(it) }.getOrNull() }
                val daysText = date?.let {
                    val d = ChronoUnit.DAYS.between(LocalDate.now(), it).toInt()
                    when {
                        d < 0 -> "Completed"
                        d == 0 -> "Today"
                        d == 1 -> "Tomorrow"
                        else -> "In $d days"
                    }
                } ?: "TBA"
                CampusCard(contentPadding = PaddingValues(14.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                SoftPillBadge(sched.subjectCode)
                                SoftPillBadge(daysText, backgroundColor = AccentAmberSoft, contentColor = AccentAmberDark)
                            }
                            Spacer(Modifier.height(2.dp))
                            Text(sched.subjectName, style = MaterialTheme.typography.titleSmall, color = DeepNavy)
                            Text(
                                text = "${sched.examDate ?: "TBA"} • ${sched.examTime ?: "TBA"}${sched.durationMinutes?.let { " • ${it}m" } ?: ""}",
                                style = MaterialTheme.typography.bodySmall,
                                color = MutedSlate,
                            )
                            if (sched.notes.isNotBlank()) {
                                Text(sched.notes, style = MaterialTheme.typography.bodySmall, color = SoftBlueText)
                            }
                        }
                    }
                }
            }
        }

        // Search & Filter papers
        item {
            SectionHeader(title = "$activeExamCode Question Papers")
        }
        item {
            CampusCard(contentPadding = PaddingValues(14.dp)) {
                OutlinedTextField(
                    value = search,
                    onValueChange = { search = it },
                    placeholder = { Text("Search papers by title or code...") },
                    leadingIcon = { Icon(Icons.Rounded.Search, null, tint = RoyalBlue) },
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(8.dp))
                CompactDropdownSelector(
                    label = "Filter by Subject",
                    selectedLabel = uiState.subjects.firstOrNull { it.id == selectedSubjectId }?.let { "${it.code} • ${it.name}" } ?: "All Subjects",
                    options = listOf(null) + uiState.subjects.map { it.id },
                    optionLabel = { id ->
                        if (id == null) "All Subjects"
                        else uiState.subjects.firstOrNull { it.id == id }?.let { "${it.code} • ${it.name}" } ?: "Subject"
                    },
                    onSelect = { selectedSubjectId = it },
                )
            }
        }

        if (matchingPapers.isEmpty()) {
            item {
                EmptyStateCard(
                    title = "No $activeExamCode papers found",
                    description = "Try clearing filters or switch between PUT and External Exam tabs.",
                )
            }
        } else {
            items(matchingPapers, key = { it.id }) { pyq ->
                CampusCard(onClick = { onOpenPyq(pyq) }) {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        SoftPillBadge(pyq.examTypeCode, backgroundColor = AccentOrangeSoft, contentColor = AccentOrangeDark)
                        SoftPillBadge(pyq.subjectCode)
                        SoftPillBadge("${pyq.examYear}", backgroundColor = LightBlueSoft, contentColor = DeepNavy)
                    }
                    Spacer(Modifier.height(8.dp))
                    Text(pyq.title, style = MaterialTheme.typography.titleMedium, color = DeepNavy)
                    Text("${pyq.semesterLabel} • ${pyq.academicSession}", style = MaterialTheme.typography.bodySmall, color = MutedSlate)
                    Spacer(Modifier.height(8.dp))
                    HorizontalDivider(color = BorderBlueSoft)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text("${pyq.fileSizeLabel} • ${pyq.downloadCount} downloads", style = MaterialTheme.typography.labelSmall, color = MutedSlate)
                        Row {
                            TextButton(onClick = { onOpenPyq(pyq) }, modifier = Modifier.heightIn(min = 48.dp)) {
                                Text("View", color = RoyalBlue, fontWeight = FontWeight.Bold)
                            }
                            TextButton(onClick = { onDownloadPyq(pyq.id, pyq.title) }, modifier = Modifier.heightIn(min = 48.dp)) {
                                Text("Download", color = AccentGreenText, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }
        }
    }
}
