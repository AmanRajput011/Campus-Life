package com.example.ui.screens

import androidx.compose.animation.AnimatedVisibility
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
import com.example.ui.CampusUiState
import com.example.ui.Routes
import com.example.ui.components.*
import com.example.ui.theme.*

@Composable
fun SubjectsScreen(
    uiState: CampusUiState,
    onNavigate: (String) -> Unit,
    contentPadding: PaddingValues,
) {
    var expandedSubjectId by remember { mutableStateOf<Long?>(uiState.subjects.firstOrNull()?.id) }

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
                Text("Subjects & Units", style = MaterialTheme.typography.headlineSmall, color = DeepNavy)
                Text("Tap any subject to expand its syllabus units and topics.", style = MaterialTheme.typography.bodySmall, color = MutedSlate)
            }
        }

        if (uiState.subjects.isEmpty()) {
            item {
                EmptyStateCard(
                    title = "No subjects found",
                    description = "Subjects added for your course and semester will appear here.",
                )
            }
        } else {
            items(uiState.subjects, key = { it.id }) { subject ->
                val units = uiState.units.filter { it.subjectId == subject.id }.sortedBy { it.unitNumber }
                val matCount = uiState.materials.count { it.subjectId == subject.id }
                val qCount = uiState.questions.count { it.subjectId == subject.id }
                val pyqCount = uiState.pyqs.count { it.subjectId == subject.id }
                val expanded = expandedSubjectId == subject.id

                CampusCard(onClick = { expandedSubjectId = if (expanded) null else subject.id }) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            SoftPillBadge(subject.code, backgroundColor = LightBlue, contentColor = RoyalBlue)
                            SoftPillBadge("${subject.credits} Credits", backgroundColor = AccentGreenSoft, contentColor = AccentGreenText)
                        }
                        Icon(
                            imageVector = if (expanded) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore,
                            contentDescription = if (expanded) "Collapse units" else "Expand units",
                            tint = RoyalBlue,
                        )
                    }
                    Spacer(Modifier.height(8.dp))
                    Text(subject.name, style = MaterialTheme.typography.titleMedium, color = DeepNavy)
                    if (subject.description.isNotBlank()) {
                        Spacer(Modifier.height(4.dp))
                        Text(subject.description, style = MaterialTheme.typography.bodySmall, color = MutedSlate)
                    }
                    Spacer(Modifier.height(10.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        SoftPillBadge("$matCount Notes", backgroundColor = LightBlueSoft, contentColor = DeepNavy)
                        SoftPillBadge("$qCount Qs", backgroundColor = AccentAmberSoft, contentColor = AccentAmberDark)
                        SoftPillBadge("$pyqCount PYQs", backgroundColor = AccentIndigoSoft, contentColor = AccentIndigo)
                    }

                    AnimatedVisibility(visible = expanded) {
                        Column(
                            modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            HorizontalDivider(color = BorderBlueSoft)
                            if (units.isEmpty()) {
                                Text("No unit breakdown added yet.", style = MaterialTheme.typography.bodySmall, color = MutedSlate)
                            } else {
                                units.forEach { unit ->
                                    val topics = uiState.topics.filter { it.unitId == unit.id }.sortedBy { it.orderIndex }
                                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                        Text(
                                            text = "Unit ${unit.unitNumber}: ${unit.title}",
                                            style = MaterialTheme.typography.titleSmall,
                                            color = RoyalBlueDark,
                                        )
                                        topics.forEach { topic ->
                                            Row(
                                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                                verticalAlignment = Alignment.Top,
                                            ) {
                                                Text("•", color = RoyalBlue, fontWeight = FontWeight.Bold)
                                                Text(topic.title, style = MaterialTheme.typography.bodySmall, color = DeepNavy)
                                            }
                                        }
                                    }
                                }
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                TextButton(onClick = { onNavigate(Routes.MATERIALS) }, modifier = Modifier.heightIn(min = 48.dp)) {
                                    Text("View Notes", color = RoyalBlue, fontWeight = FontWeight.Bold)
                                }
                                TextButton(onClick = { onNavigate(Routes.QUESTIONS) }, modifier = Modifier.heightIn(min = 48.dp)) {
                                    Text("View Questions", color = RoyalBlue, fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
