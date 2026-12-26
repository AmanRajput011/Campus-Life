package com.example.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.BookmarkBorder
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.data.local.StudyMaterialEntity
import com.example.data.model.APPROVED_EXAM_CODES
import com.example.data.model.MATERIAL_TYPE_LABELS
import com.example.ui.CampusUiState
import com.example.ui.Routes
import com.example.ui.components.*
import com.example.ui.theme.*

@Composable
fun MaterialsScreen(
    uiState: CampusUiState,
    onNavigate: (String) -> Unit,
    onToggleSave: (Long) -> Unit,
    onOpenReader: (StudyMaterialEntity) -> Unit,
    onDownload: (Long, String) -> Unit,
    contentPadding: PaddingValues,
) {
    var category by remember { mutableStateOf("all") } // all | unit_notes | pdf | revision
    var search by remember { mutableStateOf("") }
    var selectedSubjectId by remember { mutableStateOf<Long?>(null) }
    var selectedExamCode by remember { mutableStateOf<String?>(null) }
    var sortBy by remember { mutableStateOf("newest") } // newest | downloads | title
    var browseAllSemesters by remember { mutableStateOf(false) }

    val user = uiState.activeUser
    val hasProfile = user?.universityId != null && user.courseId != null && user.semesterId != null

    val filtered = remember(uiState.materials, category, search, selectedSubjectId, selectedExamCode, sortBy, browseAllSemesters, user) {
        val q = search.trim().lowercase()
        uiState.materials
            .filter { it.materialType != "syllabus" }
            .filter { m ->
                if (!browseAllSemesters && user?.semesterId != null) {
                    m.semesterId == null || m.semesterId == user.semesterId
                } else true
            }
            .filter { m ->
                when (category) {
                    "all" -> true
                    "unit_notes" -> m.materialType in setOf("unit_notes", "topic_notes", "class_notes")
                    "pdf" -> m.materialType == "pdf"
                    "revision" -> m.materialType in setOf("revision", "model_paper")
                    else -> m.materialType == category
                }
            }
            .filter { m -> selectedSubjectId == null || m.subjectId == selectedSubjectId }
            .filter { m -> selectedExamCode == null || m.examTypeCode == selectedExamCode }
            .filter { m ->
                q.isEmpty() ||
                    m.title.lowercase().contains(q) ||
                    m.description.lowercase().contains(q) ||
                    m.subjectCode.lowercase().contains(q) ||
                    m.subjectName.lowercase().contains(q)
            }
            .let { list ->
                when (sortBy) {
                    "downloads" -> list.sortedByDescending { it.downloadCount }
                    "title" -> list.sortedBy { it.title.lowercase() }
                    else -> list.sortedByDescending { it.createdAt }
                }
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
            StudySectionNav(
                activeTab = "materials",
                onSelectSyllabus = { onNavigate(Routes.SYLLABUS) },
                onSelectMaterials = {},
            )
        }

        if (!hasProfile) {
            item {
                IncompleteProfileCard(
                    missingFields = listOfNotNull(
                        if (user?.universityId == null) "University" else null,
                        if (user?.courseId == null) "Course" else null,
                        if (user?.semesterId == null) "Semester" else null,
                    ),
                    onUpdateProfile = { onNavigate(Routes.PROFILE) },
                )
            }
        }

        item {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("Notes & Study Materials", style = MaterialTheme.typography.headlineSmall, color = DeepNavy)
                Text(
                    text = if (browseAllSemesters) "Showing all semesters" else "Filtered to ${uiState.academicLine}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MutedSlate,
                )
            }
        }

        // Category pills (5 options matching web)
        item {
            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                SelectablePillChip("All Materials", category == "all", { category = "all" })
                SelectablePillChip("Unit-wise Notes", category == "unit_notes", { category = "unit_notes" })
                SelectablePillChip("PDFs", category == "pdf", { category = "pdf" })
                SelectablePillChip("Revision Notes", category == "revision", { category = "revision" })
                SelectablePillChip("PYQs", false, { onNavigate(Routes.PYQS) })
            }
        }

        // Search & Filter card
        item {
            CampusCard(contentPadding = PaddingValues(14.dp)) {
                OutlinedTextField(
                    value = search,
                    onValueChange = { search = it },
                    placeholder = { Text("Search notes, subject code, or topic...") },
                    leadingIcon = { Icon(Icons.Rounded.Search, null, tint = RoyalBlue) },
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth().testTag("materials_search_input"),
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
                        modifier = Modifier.weight(1f),
                    )
                }
                Spacer(Modifier.height(8.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Switch(
                            checked = browseAllSemesters,
                            onCheckedChange = { browseAllSemesters = it },
                        )
                        Text("Browse other semesters", style = MaterialTheme.typography.labelMedium, color = DeepNavy)
                    }
                    TextButton(
                        onClick = {
                            search = ""
                            selectedSubjectId = null
                            selectedExamCode = null
                            category = "all"
                            sortBy = "newest"
                            browseAllSemesters = false
                        },
                        modifier = Modifier.heightIn(min = 48.dp),
                    ) {
                        Text("Reset", color = RoyalBlue)
                    }
                }
            }
        }

        if (filtered.isEmpty()) {
            item {
                EmptyStateCard(
                    title = "No matching materials",
                    description = "Try clearing your filters or toggle 'Browse other semesters' to explore more notes.",
                    actionLabel = "Show All Semesters",
                    onAction = {
                        browseAllSemesters = true
                        category = "all"
                        search = ""
                        selectedSubjectId = null
                        selectedExamCode = null
                    },
                )
            }
        } else {
            items(filtered, key = { it.id }) { mat ->
                val isSaved = mat.id in uiState.savedMaterialIds
                CampusCard(onClick = { onOpenReader(mat) }) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.Top,
                    ) {
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            modifier = Modifier.weight(1f),
                        ) {
                            SoftPillBadge(
                                text = MATERIAL_TYPE_LABELS[mat.materialType] ?: mat.materialType,
                                backgroundColor = LightBlue,
                                contentColor = RoyalBlue,
                            )
                            if (mat.subjectCode.isNotBlank()) {
                                SoftPillBadge(
                                    text = mat.subjectCode,
                                    backgroundColor = LightBlueSoft,
                                    contentColor = DeepNavy,
                                )
                            }
                            if (mat.examTypeCode != null) {
                                SoftPillBadge(
                                    text = mat.examTypeCode,
                                    backgroundColor = AccentOrangeSoft,
                                    contentColor = AccentOrangeDark,
                                )
                            }
                        }
                        IconButton(onClick = { onToggleSave(mat.id) }) {
                            Icon(
                                imageVector = if (isSaved) Icons.Rounded.Bookmark else Icons.Outlined.BookmarkBorder,
                                contentDescription = if (isSaved) "Unsave material" else "Save material",
                                tint = if (isSaved) RoyalBlue else MutedSlate,
                            )
                        }
                    }
                    Text(
                        text = mat.title,
                        style = MaterialTheme.typography.titleMedium,
                        color = DeepNavy,
                    )
                    if (mat.description.isNotBlank()) {
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = mat.description,
                            style = MaterialTheme.typography.bodySmall,
                            color = MutedSlate,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                    Spacer(Modifier.height(10.dp))
                    HorizontalDivider(color = BorderBlueSoft)
                    Spacer(Modifier.height(8.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text(
                            text = "${mat.fileSizeLabel} • ${mat.downloadCount} downloads",
                            style = MaterialTheme.typography.labelSmall,
                            color = MutedSlate,
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            TextButton(
                                onClick = { onOpenReader(mat) },
                                modifier = Modifier.heightIn(min = 48.dp),
                            ) {
                                Icon(Icons.Rounded.Visibility, null, modifier = Modifier.size(16.dp), tint = RoyalBlue)
                                Spacer(Modifier.width(4.dp))
                                Text("Preview", color = RoyalBlue, fontWeight = FontWeight.Bold)
                            }
                            TextButton(
                                onClick = { onDownload(mat.id, mat.title) },
                                modifier = Modifier.heightIn(min = 48.dp),
                            ) {
                                Icon(Icons.Rounded.Download, null, modifier = Modifier.size(16.dp), tint = AccentGreenText)
                                Spacer(Modifier.width(4.dp))
                                Text("Save PDF", color = AccentGreenText, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }
        }
    }
}
