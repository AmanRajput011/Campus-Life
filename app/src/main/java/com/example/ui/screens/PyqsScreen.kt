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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.data.local.PyqEntity
import com.example.data.model.APPROVED_EXAM_CODES
import com.example.ui.CampusUiState
import com.example.ui.components.*
import com.example.ui.theme.*

@Composable
fun PyqsScreen(
    uiState: CampusUiState,
    onOpenPyq: (PyqEntity) -> Unit,
    onDownloadPyq: (Long, String) -> Unit,
    contentPadding: PaddingValues,
) {
    var search by remember { mutableStateOf("") }
    var selectedSubjectId by remember { mutableStateOf<Long?>(null) }
    var selectedExamCode by remember { mutableStateOf<String?>(null) }
    var selectedYear by remember { mutableStateOf<Int?>(null) }

    val availableYears = remember(uiState.pyqs) { uiState.pyqs.map { it.examYear }.distinct().sortedDescending() }

    val filtered = remember(uiState.pyqs, search, selectedSubjectId, selectedExamCode, selectedYear) {
        val q = search.trim().lowercase()
        uiState.pyqs
            .filter { selectedSubjectId == null || it.subjectId == selectedSubjectId }
            .filter { selectedExamCode == null || it.examTypeCode == selectedExamCode }
            .filter { selectedYear == null || it.examYear == selectedYear }
            .filter {
                q.isEmpty() ||
                    it.title.lowercase().contains(q) ||
                    it.subjectCode.lowercase().contains(q) ||
                    it.academicSession.lowercase().contains(q)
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
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("Previous Year Papers (PYQs)", style = MaterialTheme.typography.headlineSmall, color = DeepNavy)
                Text("Practice real AKTU External & PUT question papers", style = MaterialTheme.typography.bodySmall, color = MutedSlate)
            }
        }

        item {
            CampusCard(contentPadding = PaddingValues(14.dp)) {
                OutlinedTextField(
                    value = search,
                    onValueChange = { search = it },
                    placeholder = { Text("Search by subject, title, or session...") },
                    leadingIcon = { Icon(Icons.Rounded.Search, null, tint = RoyalBlue) },
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(10.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    CompactDropdownSelector(
                        label = "Subject",
                        selectedLabel = uiState.subjects.firstOrNull { it.id == selectedSubjectId }?.code ?: "All",
                        options = listOf(null) + uiState.subjects.map { it.id },
                        optionLabel = { id ->
                            if (id == null) "All Subjects"
                            else uiState.subjects.firstOrNull { it.id == id }?.let { "${it.code} • ${it.name}" } ?: "Subject"
                        },
                        onSelect = { selectedSubjectId = it },
                        modifier = Modifier.weight(1f),
                    )
                    CompactDropdownSelector(
                        label = "Exam",
                        selectedLabel = selectedExamCode ?: "All",
                        options = listOf(null) + APPROVED_EXAM_CODES,
                        optionLabel = { it ?: "All Exams" },
                        onSelect = { selectedExamCode = it },
                        modifier = Modifier.weight(0.75f),
                    )
                    CompactDropdownSelector(
                        label = "Year",
                        selectedLabel = selectedYear?.toString() ?: "All",
                        options = listOf(null) + availableYears,
                        optionLabel = { it?.toString() ?: "All Years" },
                        onSelect = { selectedYear = it },
                        modifier = Modifier.weight(0.75f),
                    )
                }
            }
        }

        if (filtered.isEmpty()) {
            item {
                EmptyStateCard(
                    title = "No PYQs match your filters",
                    description = "Try broadening your search or clearing the exam year filter.",
                )
            }
        } else {
            items(filtered, key = { it.id }) { pyq ->
                CampusCard(onClick = { onOpenPyq(pyq) }) {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        SoftPillBadge(pyq.examTypeCode, backgroundColor = AccentOrangeSoft, contentColor = AccentOrangeDark)
                        SoftPillBadge(pyq.subjectCode)
                        SoftPillBadge(pyq.academicSession, backgroundColor = AccentGreenSoft, contentColor = AccentGreenText)
                    }
                    Spacer(Modifier.height(8.dp))
                    Text(pyq.title, style = MaterialTheme.typography.titleMedium, color = DeepNavy)
                    Text("${pyq.subjectName} • ${pyq.semesterLabel}", style = MaterialTheme.typography.bodySmall, color = MutedSlate)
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
                                Icon(Icons.Rounded.MenuBook, null, modifier = Modifier.size(16.dp), tint = RoyalBlue)
                                Spacer(Modifier.width(4.dp))
                                Text("Open Paper", color = RoyalBlue, fontWeight = FontWeight.Bold)
                            }
                            TextButton(onClick = { onDownloadPyq(pyq.id, pyq.title) }, modifier = Modifier.heightIn(min = 48.dp)) {
                                Icon(Icons.Rounded.Download, null, modifier = Modifier.size(16.dp), tint = AccentGreenText)
                            }
                        }
                    }
                }
            }
        }
    }
}
