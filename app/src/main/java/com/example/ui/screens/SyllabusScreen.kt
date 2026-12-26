package com.example.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.data.local.StudyMaterialEntity
import com.example.ui.CampusUiState
import com.example.ui.Routes
import com.example.ui.components.*
import com.example.ui.theme.*

@Composable
fun SyllabusScreen(
    uiState: CampusUiState,
    onNavigate: (String) -> Unit,
    onOpenReader: (StudyMaterialEntity) -> Unit,
    onDownload: (Long, String) -> Unit,
    contentPadding: PaddingValues,
) {
    var mode by remember { mutableStateOf("course") } // course | year
    val syllabi = remember(uiState.materials, mode, uiState.activeUser) {
        uiState.materials
            .filter { it.materialType == "syllabus" }
            .filter { m ->
                if (mode == "year" && uiState.activeUser?.academicYearId != null) {
                    m.academicYearId == null || m.academicYearId == uiState.activeUser.academicYearId
                } else true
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
                activeTab = "syllabus",
                onSelectSyllabus = {},
                onSelectMaterials = { onNavigate(Routes.MATERIALS) },
            )
        }

        item {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("Official Syllabus", style = MaterialTheme.typography.headlineSmall, color = DeepNavy)
                Text("Course-wise and year-wise AKTU curriculum documents", style = MaterialTheme.typography.bodySmall, color = MutedSlate)
            }
        }

        // Read-only academic summary card
        item {
            CampusCard(containerColor = LightBlueSoft, borderColor = BorderBlue) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text("YOUR ACADEMIC SCOPE", style = MaterialTheme.typography.labelSmall, color = RoyalBlue)
                        Text(
                            text = uiState.academicLine,
                            style = MaterialTheme.typography.titleSmall,
                            color = DeepNavy,
                        )
                        Text(
                            text = uiState.activeUniversity?.shortName ?: "University not set",
                            style = MaterialTheme.typography.bodySmall,
                            color = MutedSlate,
                        )
                    }
                    TextButton(
                        onClick = { onNavigate(Routes.PROFILE) },
                        modifier = Modifier.heightIn(min = 48.dp),
                    ) {
                        Text("Update Profile", color = RoyalBlue, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }

        // Mode toggle
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                SelectablePillChip(
                    label = "Course-wise",
                    selected = mode == "course",
                    onClick = { mode = "course" },
                    modifier = Modifier.weight(1f),
                )
                SelectablePillChip(
                    label = "Year-wise",
                    selected = mode == "year",
                    onClick = { mode = "year" },
                    modifier = Modifier.weight(1f),
                )
            }
        }

        if (syllabi.isEmpty()) {
            item {
                EmptyStateCard(
                    title = "No syllabus documents yet",
                    description = "Switch to Course-wise or ask your campus admin to upload the latest syllabus PDF.",
                )
            }
        } else {
            items(syllabi, key = { it.id }) { doc ->
                CampusCard(onClick = { onOpenReader(doc) }) {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        SoftPillBadge("SYLLABUS", backgroundColor = AccentIndigoSoft, contentColor = AccentIndigo)
                        if (doc.yearLabel.isNotBlank()) SoftPillBadge(doc.yearLabel)
                        if (doc.semesterLabel.isNotBlank()) SoftPillBadge(doc.semesterLabel)
                    }
                    Spacer(Modifier.height(8.dp))
                    Text(doc.title, style = MaterialTheme.typography.titleMedium, color = DeepNavy)
                    Spacer(Modifier.height(4.dp))
                    Text(doc.description, style = MaterialTheme.typography.bodySmall, color = MutedSlate)
                    Spacer(Modifier.height(10.dp))
                    HorizontalDivider(color = BorderBlueSoft)
                    Spacer(Modifier.height(6.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text("${doc.fileSizeLabel} • ${doc.downloadCount} downloads", style = MaterialTheme.typography.labelSmall, color = MutedSlate)
                        Row {
                            TextButton(onClick = { onOpenReader(doc) }, modifier = Modifier.heightIn(min = 48.dp)) {
                                Icon(Icons.Rounded.MenuBook, null, modifier = Modifier.size(16.dp), tint = RoyalBlue)
                                Spacer(Modifier.width(4.dp))
                                Text("Preview", color = RoyalBlue, fontWeight = FontWeight.Bold)
                            }
                            TextButton(onClick = { onDownload(doc.id, doc.title) }, modifier = Modifier.heightIn(min = 48.dp)) {
                                Icon(Icons.Rounded.Download, null, modifier = Modifier.size(16.dp), tint = AccentGreenText)
                                Spacer(Modifier.width(4.dp))
                                Text("Download", color = AccentGreenText, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }
        }

        // Quick link to subjects
        item {
            CampusCard(onClick = { onNavigate(Routes.SUBJECTS) }, containerColor = PureWhite) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Icon(Icons.Rounded.AutoStories, contentDescription = null, tint = RoyalBlue)
                        Column {
                            Text("Explore Subjects & Units", style = MaterialTheme.typography.titleSmall, color = DeepNavy)
                            Text("Expand unit-by-unit topics for your semester", style = MaterialTheme.typography.bodySmall, color = MutedSlate)
                        }
                    }
                    Icon(Icons.Rounded.ChevronRight, contentDescription = null, tint = RoyalBlue)
                }
            }
        }
    }
}
