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
import com.example.data.model.MATERIAL_TYPE_LABELS
import com.example.ui.CampusUiState
import com.example.ui.components.*
import com.example.ui.theme.*

@Composable
fun SavedScreen(
    uiState: CampusUiState,
    onToggleSaveMaterial: (Long) -> Unit,
    onToggleBookmarkQuestion: (Long) -> Unit,
    onOpenMaterial: (StudyMaterialEntity) -> Unit,
    onOpenRecent: (String, Long) -> Unit,
    contentPadding: PaddingValues,
) {
    var tab by remember { mutableIntStateOf(0) } // 0 = Materials, 1 = Questions, 2 = Recent

    val savedMaterials = remember(uiState.materials, uiState.savedMaterialIds) {
        uiState.materials.filter { it.id in uiState.savedMaterialIds }
    }
    val bookmarkedQuestions = remember(uiState.questions, uiState.bookmarkedQuestionIds) {
        uiState.questions.filter { it.id in uiState.bookmarkedQuestionIds }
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
                Text("Saved & Bookmarks", style = MaterialTheme.typography.headlineSmall, color = DeepNavy)
                Text("Your personal study library on this device", style = MaterialTheme.typography.bodySmall, color = MutedSlate)
            }
        }

        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                SelectablePillChip("Materials (${savedMaterials.size})", tab == 0, { tab = 0 }, Modifier.weight(1f))
                SelectablePillChip("Questions (${bookmarkedQuestions.size})", tab == 1, { tab = 1 }, Modifier.weight(1f))
                SelectablePillChip("Recent (${uiState.recentlyViewed.size})", tab == 2, { tab = 2 }, Modifier.weight(1f))
            }
        }

        when (tab) {
            0 -> {
                if (savedMaterials.isEmpty()) {
                    item { EmptyStateCard("No saved materials", "Tap the bookmark icon on any note or syllabus to keep it handy here.") }
                } else {
                    items(savedMaterials, key = { it.id }) { mat ->
                        CampusCard(onClick = { onOpenMaterial(mat) }) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                SoftPillBadge(MATERIAL_TYPE_LABELS[mat.materialType] ?: mat.materialType)
                                IconButton(onClick = { onToggleSaveMaterial(mat.id) }) {
                                    Icon(Icons.Rounded.BookmarkRemove, contentDescription = "Remove saved", tint = DangerRed)
                                }
                            }
                            Text(mat.title, style = MaterialTheme.typography.titleMedium, color = DeepNavy)
                            Text("${mat.subjectCode} • ${mat.fileSizeLabel}", style = MaterialTheme.typography.bodySmall, color = MutedSlate)
                        }
                    }
                }
            }
            1 -> {
                if (bookmarkedQuestions.isEmpty()) {
                    item { EmptyStateCard("No bookmarked questions", "Bookmark important 2-mark & 7-mark questions for fast exam revision.") }
                } else {
                    items(bookmarkedQuestions, key = { it.id }) { q ->
                        CampusCard {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    SoftPillBadge("${q.marks} Marks", AccentIndigoSoft, AccentIndigo)
                                    SoftPillBadge(q.subjectCode)
                                }
                                IconButton(onClick = { onToggleBookmarkQuestion(q.id) }) {
                                    Icon(Icons.Rounded.BookmarkRemove, contentDescription = "Remove bookmark", tint = DangerRed)
                                }
                            }
                            Text(q.questionText, style = MaterialTheme.typography.titleSmall, color = DeepNavy)
                            if (q.answerText.isNotBlank()) {
                                Spacer(Modifier.height(6.dp))
                                Text(q.answerText, style = MaterialTheme.typography.bodySmall, color = MutedSlate)
                            }
                        }
                    }
                }
            }
            else -> {
                if (uiState.recentlyViewed.isEmpty()) {
                    item { EmptyStateCard("No reading history yet", "Open any note, syllabus, or PYQ to resume it quickly from here.") }
                } else {
                    items(uiState.recentlyViewed, key = { it.id }) { rec ->
                        CampusCard(onClick = { onOpenRecent(rec.itemType, rec.itemId) }) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(rec.title, style = MaterialTheme.typography.titleSmall, color = DeepNavy)
                                    Text(
                                        "${rec.subjectCode.ifBlank { rec.itemType.uppercase() }} • ${rec.itemType.uppercase()}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MutedSlate,
                                    )
                                }
                                Text("Open", color = RoyalBlue, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }
        }
    }
}
