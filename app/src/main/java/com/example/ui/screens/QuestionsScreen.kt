package com.example.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.BookmarkBorder
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.data.model.APPROVED_QUESTION_MARKS
import com.example.ui.CampusUiState
import com.example.ui.components.*
import com.example.ui.theme.*

@Composable
fun QuestionsScreen(
    uiState: CampusUiState,
    onToggleBookmark: (Long) -> Unit,
    contentPadding: PaddingValues,
) {
    var selectedMarks by remember { mutableStateOf<Int?>(null) } // null = all, strictly 2 or 7
    var search by remember { mutableStateOf("") }
    var selectedSubjectId by remember { mutableStateOf<Long?>(null) }
    var selectedDifficulty by remember { mutableStateOf<String?>(null) }
    var expandedQuestionId by remember { mutableStateOf<Long?>(null) }

    val filtered = remember(uiState.questions, selectedMarks, search, selectedSubjectId, selectedDifficulty) {
        val q = search.trim().lowercase()
        uiState.questions
            .filter { it.marks in APPROVED_QUESTION_MARKS }
            .filter { selectedMarks == null || it.marks == selectedMarks }
            .filter { selectedSubjectId == null || it.subjectId == selectedSubjectId }
            .filter { selectedDifficulty == null || it.difficulty.equals(selectedDifficulty, ignoreCase = true) }
            .filter {
                q.isEmpty() ||
                    it.questionText.lowercase().contains(q) ||
                    it.subjectCode.lowercase().contains(q) ||
                    it.answerText.lowercase().contains(q)
            }
    }

    val count2 = uiState.questions.count { it.marks == 2 }
    val count7 = uiState.questions.count { it.marks == 7 }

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
                Text("Important Questions", style = MaterialTheme.typography.headlineSmall, color = DeepNavy)
                Text("Exam-ready question bank organized strictly into 2 Marks & 7 Marks", style = MaterialTheme.typography.bodySmall, color = MutedSlate)
            }
        }

        // Strict 2 & 7 Marks pills
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                SelectablePillChip(
                    label = "All (${count2 + count7})",
                    selected = selectedMarks == null,
                    onClick = { selectedMarks = null },
                    modifier = Modifier.weight(1f),
                )
                SelectablePillChip(
                    label = "2 Marks ($count2)",
                    selected = selectedMarks == 2,
                    onClick = { selectedMarks = 2 },
                    modifier = Modifier.weight(1f).testTag("questions_filter_2"),
                )
                SelectablePillChip(
                    label = "7 Marks ($count7)",
                    selected = selectedMarks == 7,
                    onClick = { selectedMarks = 7 },
                    modifier = Modifier.weight(1f).testTag("questions_filter_7"),
                )
            }
        }

        // Search & Filter card
        item {
            CampusCard(contentPadding = PaddingValues(14.dp)) {
                OutlinedTextField(
                    value = search,
                    onValueChange = { search = it },
                    placeholder = { Text("Search questions or keywords...") },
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
                        label = "Difficulty",
                        selectedLabel = selectedDifficulty?.replaceFirstChar { it.uppercase() } ?: "All",
                        options = listOf(null, "easy", "medium", "hard"),
                        optionLabel = { it?.replaceFirstChar { c -> c.uppercase() } ?: "All Levels" },
                        onSelect = { selectedDifficulty = it },
                        modifier = Modifier.weight(1f),
                    )
                }
            }
        }

        if (filtered.isEmpty()) {
            item {
                EmptyStateCard(
                    title = "No questions match",
                    description = "Clear your filters to browse all 2-mark and 7-mark important questions.",
                )
            }
        } else {
            items(filtered, key = { it.id }) { q ->
                val isBookmarked = q.id in uiState.bookmarkedQuestionIds
                val expanded = expandedQuestionId == q.id
                val diffColors = when (q.difficulty.lowercase()) {
                    "easy" -> AccentGreenSoft to AccentGreenText
                    "hard" -> DangerRedSoft to DangerRedDark
                    else -> AccentAmberSoft to AccentAmberDark
                }

                CampusCard(onClick = { expandedQuestionId = if (expanded) null else q.id }) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            SoftPillBadge(
                                text = "${q.marks} Marks",
                                backgroundColor = if (q.marks == 7) AccentIndigoSoft else LightBlue,
                                contentColor = if (q.marks == 7) AccentIndigo else RoyalBlue,
                            )
                            SoftPillBadge(q.subjectCode, backgroundColor = LightBlueSoft, contentColor = DeepNavy)
                            SoftPillBadge(
                                text = q.difficulty.replaceFirstChar { it.uppercase() },
                                backgroundColor = diffColors.first,
                                contentColor = diffColors.second,
                            )
                        }
                        IconButton(onClick = { onToggleBookmark(q.id) }) {
                            Icon(
                                imageVector = if (isBookmarked) Icons.Rounded.Bookmark else Icons.Outlined.BookmarkBorder,
                                contentDescription = if (isBookmarked) "Remove bookmark" else "Bookmark question",
                                tint = if (isBookmarked) RoyalBlue else MutedSlate,
                            )
                        }
                    }
                    Text(
                        text = q.questionText,
                        style = MaterialTheme.typography.titleMedium,
                        color = DeepNavy,
                    )
                    if (q.askedInYears.isNotBlank()) {
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = "Asked in: ${q.askedInYears}",
                            style = MaterialTheme.typography.labelSmall,
                            color = MutedSlate,
                        )
                    }
                    AnimatedVisibility(visible = expanded) {
                        Column(
                            modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            HorizontalDivider(color = BorderBlueSoft)
                            Text("Verified Answer", style = MaterialTheme.typography.labelLarge, color = AccentGreenText)
                            Text(
                                text = q.answerText.ifBlank { "Answer will be published by faculty soon." },
                                style = MaterialTheme.typography.bodyMedium,
                                color = DeepNavy,
                            )
                            if (q.explanation.isNotBlank()) {
                                Surface(
                                    color = LightBlueSoft,
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Column(modifier = Modifier.padding(10.dp)) {
                                        Text("Exam Tip", style = MaterialTheme.typography.labelSmall, color = RoyalBlue, fontWeight = FontWeight.Bold)
                                        Text(q.explanation, style = MaterialTheme.typography.bodySmall, color = DeepNavy)
                                    }
                                }
                            }
                        }
                    }
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = if (expanded) "Tap to hide answer" else "Tap to view verified answer",
                        style = MaterialTheme.typography.labelSmall,
                        color = RoyalBlue,
                    )
                }
            }
        }
    }
}
