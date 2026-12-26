package com.example.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.example.data.local.SubjectEntity
import com.example.data.model.APPROVED_EXAM_CODES
import com.example.data.model.APPROVED_QUESTION_MARKS
import com.example.data.model.MATERIAL_TYPE_LABELS
import com.example.ui.CampusUiState
import com.example.ui.components.CompactDropdownSelector

@Composable
fun AddMaterialDialog(
    uiState: CampusUiState,
    onDismiss: () -> Unit,
    onSubmit: (title: String, desc: String, type: String, subject: SubjectEntity, unit: Int?, examCode: String?, body: String) -> Unit,
) {
    var title by remember { mutableStateOf("") }
    var desc by remember { mutableStateOf("") }
    var body by remember { mutableStateOf("") }
    var type by remember { mutableStateOf("unit_notes") }
    var examCode by remember { mutableStateOf<String?>(null) }
    var selectedSubject by remember { mutableStateOf(uiState.subjects.firstOrNull()) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Publish Study Material") },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Title") }, singleLine = true, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth())
                CompactDropdownSelector(
                    label = "Subject",
                    selectedLabel = selectedSubject?.let { "${it.code} • ${it.name}" } ?: "Select subject",
                    options = uiState.subjects,
                    optionLabel = { "${it.code} • ${it.name}" },
                    onSelect = { selectedSubject = it },
                )
                CompactDropdownSelector(
                    label = "Material Type",
                    selectedLabel = MATERIAL_TYPE_LABELS[type] ?: type,
                    options = MATERIAL_TYPE_LABELS.keys.toList(),
                    optionLabel = { MATERIAL_TYPE_LABELS[it] ?: it },
                    onSelect = { type = it },
                )
                CompactDropdownSelector(
                    label = "Exam Tag (Optional)",
                    selectedLabel = examCode ?: "General",
                    options = listOf(null) + APPROVED_EXAM_CODES,
                    optionLabel = { it ?: "General" },
                    onSelect = { examCode = it },
                )
                OutlinedTextField(value = desc, onValueChange = { desc = it }, label = { Text("Short Description") }, minLines = 2, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = body, onValueChange = { body = it }, label = { Text("Notes / Preview Content") }, minLines = 3, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth())
            }
        },
        confirmButton = {
            Button(
                enabled = title.trim().isNotEmpty() && selectedSubject != null,
                onClick = {
                    selectedSubject?.let { onSubmit(title, desc, type, it, null, examCode, body) }
                    onDismiss()
                },
            ) { Text("Publish") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

@Composable
fun AddQuestionDialog(
    uiState: CampusUiState,
    onDismiss: () -> Unit,
    onSubmitSingle: (subject: SubjectEntity, text: String, marks: Int, difficulty: String, unit: Int?, years: String, answer: String, explanation: String) -> Unit,
    onSubmitBulk: (subject: SubjectEntity, rawLines: String) -> Unit,
) {
    var bulkMode by remember { mutableStateOf(false) }
    var selectedSubject by remember { mutableStateOf(uiState.subjects.firstOrNull()) }
    var qText by remember { mutableStateOf("") }
    var marks by remember { mutableIntStateOf(2) }
    var difficulty by remember { mutableStateOf("medium") }
    var years by remember { mutableStateOf("") }
    var answer by remember { mutableStateOf("") }
    var explanation by remember { mutableStateOf("") }
    var bulkText by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Add Important Question(s)") },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(selected = !bulkMode, onClick = { bulkMode = false }, label = { Text("Single") })
                    FilterChip(selected = bulkMode, onClick = { bulkMode = true }, label = { Text("Bulk Import") })
                }
                CompactDropdownSelector(
                    label = "Subject",
                    selectedLabel = selectedSubject?.let { "${it.code} • ${it.name}" } ?: "Select subject",
                    options = uiState.subjects,
                    optionLabel = { "${it.code} • ${it.name}" },
                    onSelect = { selectedSubject = it },
                )
                if (bulkMode) {
                    Text(
                        "One per line: Question | 2 or 7 | easy/medium/hard | Answer",
                        style = MaterialTheme.typography.bodySmall,
                    )
                    OutlinedTextField(
                        value = bulkText,
                        onValueChange = { bulkText = it },
                        minLines = 5,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth(),
                    )
                } else {
                    OutlinedTextField(value = qText, onValueChange = { qText = it }, label = { Text("Question Text") }, minLines = 2, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth())
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        CompactDropdownSelector(
                            label = "Marks",
                            selectedLabel = "$marks Marks",
                            options = APPROVED_QUESTION_MARKS,
                            optionLabel = { "$it Marks" },
                            onSelect = { marks = it },
                            modifier = Modifier.weight(1f),
                        )
                        CompactDropdownSelector(
                            label = "Difficulty",
                            selectedLabel = difficulty.replaceFirstChar { it.uppercase() },
                            options = listOf("easy", "medium", "hard"),
                            optionLabel = { it.replaceFirstChar { c -> c.uppercase() } },
                            onSelect = { difficulty = it },
                            modifier = Modifier.weight(1f),
                        )
                    }
                    OutlinedTextField(value = years, onValueChange = { years = it }, label = { Text("Asked in Years (e.g. 2022, 2024)") }, singleLine = true, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = answer, onValueChange = { answer = it }, label = { Text("Answer") }, minLines = 2, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = explanation, onValueChange = { explanation = it }, label = { Text("Exam Tip (Optional)") }, singleLine = true, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth())
                }
            }
        },
        confirmButton = {
            Button(
                enabled = selectedSubject != null && if (bulkMode) bulkText.isNotBlank() else qText.isNotBlank(),
                onClick = {
                    val sub = selectedSubject ?: return@Button
                    if (bulkMode) onSubmitBulk(sub, bulkText)
                    else onSubmitSingle(sub, qText, marks, difficulty, null, years, answer, explanation)
                    onDismiss()
                },
            ) { Text(if (bulkMode) "Import" else "Save") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

@Composable
fun AddPyqDialog(
    uiState: CampusUiState,
    onDismiss: () -> Unit,
    onSubmit: (title: String, subject: SubjectEntity, examCode: String, year: Int, session: String, body: String) -> Unit,
) {
    var title by remember { mutableStateOf("") }
    var selectedSubject by remember { mutableStateOf(uiState.subjects.firstOrNull()) }
    var examCode by remember { mutableStateOf("EXTERNAL") }
    var yearText by remember { mutableStateOf("2025") }
    var session by remember { mutableStateOf("2024-25") }
    var body by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Add Exam Paper (PYQ)") },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Paper Title") }, singleLine = true, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth())
                CompactDropdownSelector(
                    label = "Subject",
                    selectedLabel = selectedSubject?.let { "${it.code} • ${it.name}" } ?: "Select",
                    options = uiState.subjects,
                    optionLabel = { "${it.code} • ${it.name}" },
                    onSelect = { selectedSubject = it },
                )
                CompactDropdownSelector(
                    label = "Exam Type",
                    selectedLabel = examCode,
                    options = APPROVED_EXAM_CODES,
                    optionLabel = { if (it == "PUT") "PUT (Pre-University Test)" else "EXTERNAL (Semester Exam)" },
                    onSelect = { examCode = it },
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = yearText, onValueChange = { yearText = it }, label = { Text("Year") }, singleLine = true, shape = RoundedCornerShape(12.dp), modifier = Modifier.weight(1f))
                    OutlinedTextField(value = session, onValueChange = { session = it }, label = { Text("Session") }, singleLine = true, shape = RoundedCornerShape(12.dp), modifier = Modifier.weight(1f))
                }
                OutlinedTextField(value = body, onValueChange = { body = it }, label = { Text("Paper Summary / Questions") }, minLines = 3, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth())
            }
        },
        confirmButton = {
            Button(
                enabled = title.trim().isNotEmpty() && selectedSubject != null,
                onClick = {
                    val sub = selectedSubject ?: return@Button
                    onSubmit(title, sub, examCode, yearText.toIntOrNull() ?: 2025, session, body)
                    onDismiss()
                },
            ) { Text("Add Paper") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

@Composable
fun PublishAnnouncementDialog(
    onDismiss: () -> Unit,
    onSubmit: (title: String, body: String, category: String, priority: String, isPinned: Boolean) -> Unit,
) {
    var title by remember { mutableStateOf("") }
    var body by remember { mutableStateOf("") }
    var category by remember { mutableStateOf("important_announcement") }
    var priority by remember { mutableStateOf("normal") }
    var isPinned by remember { mutableStateOf(false) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Publish Announcement") },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Notice Title") }, singleLine = true, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = body, onValueChange = { body = it }, label = { Text("Message Body") }, minLines = 3, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth())
                CompactDropdownSelector(
                    label = "Category",
                    selectedLabel = category.replace("_", " ").replaceFirstChar { it.uppercase() },
                    options = listOf("important_announcement", "exam_schedule", "event_activity", "syllabus_update", "app_update", "urgent_alert"),
                    optionLabel = { it.replace("_", " ").replaceFirstChar { c -> c.uppercase() } },
                    onSelect = { category = it },
                )
                CompactDropdownSelector(
                    label = "Priority",
                    selectedLabel = priority.replaceFirstChar { it.uppercase() },
                    options = listOf("normal", "important", "urgent"),
                    optionLabel = { it.replaceFirstChar { c -> c.uppercase() } },
                    onSelect = { priority = it },
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Checkbox(checked = isPinned, onCheckedChange = { isPinned = it })
                    Text("Pin notice to top", modifier = Modifier.padding(top = 12.dp))
                }
            }
        },
        confirmButton = {
            Button(
                enabled = title.trim().isNotEmpty() && body.trim().isNotEmpty(),
                onClick = { onSubmit(title, body, category, priority, isPinned); onDismiss() },
            ) { Text("Publish & Notify") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}

@Composable
fun AddSubjectDialog(
    uiState: CampusUiState,
    onDismiss: () -> Unit,
    onSubmit: (name: String, code: String, credits: Int, semesterId: Long, courseId: Long, branchId: Long?, universityId: Long, desc: String) -> Unit,
) {
    var name by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    var credits by remember { mutableStateOf("4") }
    var desc by remember { mutableStateOf("") }
    var selectedSem by remember { mutableStateOf(uiState.semesters.firstOrNull()) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Add Subject") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Subject Name") }, singleLine = true, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth())
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = code, onValueChange = { code = it }, label = { Text("Code (e.g. BCS501)") }, singleLine = true, shape = RoundedCornerShape(12.dp), modifier = Modifier.weight(1f))
                    OutlinedTextField(value = credits, onValueChange = { credits = it }, label = { Text("Credits") }, singleLine = true, shape = RoundedCornerShape(12.dp), modifier = Modifier.weight(0.5f))
                }
                CompactDropdownSelector(
                    label = "Semester",
                    selectedLabel = selectedSem?.label ?: "Select",
                    options = uiState.semesters,
                    optionLabel = { it.label },
                    onSelect = { selectedSem = it },
                )
                OutlinedTextField(value = desc, onValueChange = { desc = it }, label = { Text("Description") }, singleLine = true, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth())
            }
        },
        confirmButton = {
            Button(
                enabled = name.trim().isNotEmpty() && code.trim().isNotEmpty() && selectedSem != null,
                onClick = {
                    val sem = selectedSem ?: return@Button
                    val course = uiState.courses.firstOrNull { it.id == sem.courseId }
                    onSubmit(
                        name,
                        code,
                        credits.toIntOrNull() ?: 4,
                        sem.id,
                        sem.courseId,
                        null,
                        course?.universityId ?: uiState.universities.firstOrNull()?.id ?: 1L,
                        desc,
                    )
                    onDismiss()
                },
            ) { Text("Add") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
    )
}
