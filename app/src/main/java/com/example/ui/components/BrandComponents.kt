package com.example.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.R
import com.example.ui.theme.*

@Composable
fun BrandLogo(
    size: Dp = 44.dp,
    showWordmark: Boolean = true,
    showTagline: Boolean = false,
    subtitle: String? = null,
    modifier: Modifier = Modifier,
) {
    Row(
        modifier = modifier,
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Box(
            modifier = Modifier
                .size(size)
                .shadow(4.dp, RoundedCornerShape(14.dp))
                .clip(RoundedCornerShape(14.dp))
                .background(
                    Brush.linearGradient(listOf(RoyalBlue, RoyalBlueDark)),
                ),
            contentAlignment = Alignment.Center,
        ) {
            Image(
                painter = painterResource(R.drawable.campus_life_logo),
                contentDescription = "Campus Life logo",
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize(),
            )
        }
        if (showWordmark) {
            Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
                Text(
                    text = "Campus Life",
                    fontFamily = FredokaFontFamily,
                    fontWeight = FontWeight.Bold,
                    fontSize = if (size >= 40.dp) 18.sp else 16.sp,
                    color = MaterialTheme.colorScheme.onBackground,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                if (subtitle != null) {
                    Text(
                        text = subtitle,
                        style = MaterialTheme.typography.labelSmall,
                        color = RoyalBlue,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                } else if (showTagline) {
                    Text(
                        text = "Study • Connect • Explore",
                        style = MaterialTheme.typography.labelSmall,
                        color = MutedSlate,
                        maxLines = 1,
                    )
                }
            }
        }
    }
}

@Composable
fun CampusCard(
    modifier: Modifier = Modifier,
    containerColor: Color = MaterialTheme.colorScheme.surface,
    borderColor: Color = BorderBlueSoft,
    cornerRadius: Dp = 20.dp,
    elevation: Dp = 2.dp,
    onClick: (() -> Unit)? = null,
    contentPadding: PaddingValues = PaddingValues(16.dp),
    content: @Composable ColumnScope.() -> Unit,
) {
    val shape = RoundedCornerShape(cornerRadius)
    if (onClick != null) {
        Surface(
            onClick = onClick,
            modifier = modifier,
            shape = shape,
            color = containerColor,
            shadowElevation = elevation,
            border = BorderStroke(1.dp, borderColor),
        ) {
            Column(modifier = Modifier.padding(contentPadding), content = content)
        }
    } else {
        Surface(
            modifier = modifier,
            shape = shape,
            color = containerColor,
            shadowElevation = elevation,
            border = BorderStroke(1.dp, borderColor),
        ) {
            Column(modifier = Modifier.padding(contentPadding), content = content)
        }
    }
}

@Composable
fun PrimaryGradientButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    loading: Boolean = false,
    leadingIcon: ImageVector? = null,
    testTag: String? = null,
) {
    val baseModifier = modifier
        .fillMaxWidth()
        .heightIn(min = 50.dp)
        .let { if (testTag != null) it.testTag(testTag) else it }
        .clip(RoundedCornerShape(16.dp))
        .background(
            if (enabled) Brush.horizontalGradient(listOf(RoyalBlue, RoyalBlueDark))
            else Brush.horizontalGradient(listOf(MutedSlate.copy(alpha = 0.45f), MutedSlate.copy(alpha = 0.45f))),
        )
        .clickable(enabled = enabled && !loading, onClick = onClick)

    Box(
        modifier = baseModifier.padding(horizontal = 20.dp, vertical = 12.dp),
        contentAlignment = Alignment.Center,
    ) {
        if (loading) {
            CircularProgressIndicator(
                color = PureWhite,
                strokeWidth = 2.5.dp,
                modifier = Modifier.size(22.dp),
            )
        } else {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                if (leadingIcon != null) {
                    Icon(
                        imageVector = leadingIcon,
                        contentDescription = null,
                        tint = PureWhite,
                        modifier = Modifier.size(20.dp),
                    )
                }
                Text(
                    text = text,
                    style = MaterialTheme.typography.labelLarge,
                    color = PureWhite,
                    fontSize = 15.sp,
                )
            }
        }
    }
}

@Composable
fun CampusTextField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    placeholder: String = "",
    leadingIcon: ImageVector? = null,
    trailingIcon: @Composable (() -> Unit)? = null,
    visualTransformation: VisualTransformation = VisualTransformation.None,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    keyboardActions: KeyboardActions = KeyboardActions.Default,
    singleLine: Boolean = true,
    minLines: Int = 1,
    isError: Boolean = false,
    supportingText: String? = null,
    modifier: Modifier = Modifier,
) {
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        label = { Text(label) },
        placeholder = if (placeholder.isNotEmpty()) {
            { Text(placeholder, color = SubtleSlate) }
        } else null,
        leadingIcon = if (leadingIcon != null) {
            {
                Box(
                    modifier = Modifier
                        .size(30.dp)
                        .clip(CircleShape)
                        .background(LightBlue),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        imageVector = leadingIcon,
                        contentDescription = null,
                        tint = RoyalBlue,
                        modifier = Modifier.size(16.dp),
                    )
                }
            }
        } else null,
        trailingIcon = trailingIcon,
        visualTransformation = visualTransformation,
        keyboardOptions = keyboardOptions,
        keyboardActions = keyboardActions,
        singleLine = singleLine,
        minLines = minLines,
        isError = isError,
        supportingText = supportingText?.let { { Text(it) } },
        shape = RoundedCornerShape(16.dp),
        colors = OutlinedTextFieldDefaults.colors(
            focusedContainerColor = PureWhite,
            unfocusedContainerColor = LightBlueSoft.copy(alpha = 0.65f),
            focusedBorderColor = RoyalBlue,
            unfocusedBorderColor = BorderBlue,
            focusedLabelColor = RoyalBlue,
            unfocusedLabelColor = MutedSlate,
            cursorColor = RoyalBlue,
        ),
        modifier = modifier.fillMaxWidth(),
    )
}

@Composable
fun SoftPillBadge(
    text: String,
    backgroundColor: Color = LightBlue,
    contentColor: Color = RoyalBlue,
    icon: ImageVector? = null,
    modifier: Modifier = Modifier,
) {
    Row(
        modifier = modifier
            .clip(RoundedCornerShape(99.dp))
            .background(backgroundColor)
            .padding(horizontal = 10.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        if (icon != null) {
            Icon(icon, contentDescription = null, tint = contentColor, modifier = Modifier.size(13.dp))
        }
        Text(
            text = text,
            style = MaterialTheme.typography.labelSmall,
            color = contentColor,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
fun EmptyStateCard(
    title: String,
    description: String,
    imageRes: Int = R.drawable.study_materials_empty,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null,
    modifier: Modifier = Modifier,
) {
    CampusCard(
        modifier = modifier.fillMaxWidth(),
        contentPadding = PaddingValues(24.dp),
    ) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Image(
                painter = painterResource(imageRes),
                contentDescription = title,
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .size(120.dp)
                    .clip(RoundedCornerShape(22.dp)),
            )
            Text(
                text = title,
                style = MaterialTheme.typography.titleMedium,
                color = DeepNavy,
                textAlign = TextAlign.Center,
            )
            Text(
                text = description,
                style = MaterialTheme.typography.bodyMedium,
                color = MutedSlate,
                textAlign = TextAlign.Center,
            )
            if (actionLabel != null && onAction != null) {
                Spacer(Modifier.height(4.dp))
                Button(
                    onClick = onAction,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.heightIn(min = 48.dp),
                ) {
                    Text(actionLabel)
                }
            }
        }
    }
}

@Composable
fun IncompleteProfileCard(
    missingFields: List<String>,
    onUpdateProfile: () -> Unit,
    modifier: Modifier = Modifier,
) {
    CampusCard(
        modifier = modifier.fillMaxWidth(),
        containerColor = WarningBg,
        borderColor = WarningBorder.copy(alpha = 0.5f),
    ) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.Top,
        ) {
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(AccentYellowSoft),
                contentAlignment = Alignment.Center,
            ) {
                Icon(Icons.Rounded.Info, contentDescription = null, tint = WarningText)
            }
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    text = "Complete your academic profile",
                    style = MaterialTheme.typography.titleSmall,
                    color = WarningText,
                )
                Text(
                    text = if (missingFields.isEmpty()) "Select your university, course, branch, and semester for tailored study content."
                    else "Missing: ${missingFields.joinToString(", ")}.",
                    style = MaterialTheme.typography.bodySmall,
                    color = WarningText.copy(alpha = 0.9f),
                )
                TextButton(
                    onClick = onUpdateProfile,
                    contentPadding = PaddingValues(horizontal = 0.dp, vertical = 4.dp),
                    modifier = Modifier.heightIn(min = 48.dp),
                ) {
                    Text("Update Profile", color = RoyalBlue, fontWeight = FontWeight.Bold)
                    Icon(Icons.Rounded.ChevronRight, contentDescription = null, tint = RoyalBlue)
                }
            }
        }
    }
}

@Composable
fun StudySectionNav(
    activeTab: String, // "syllabus" | "materials"
    onSelectSyllabus: () -> Unit,
    onSelectMaterials: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        color = LightBlue,
        border = BorderStroke(1.dp, BorderBlue),
    ) {
        Row(
            modifier = Modifier.padding(4.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            StudySegmentTab(
                label = "Syllabus",
                icon = Icons.Rounded.MenuBook,
                selected = activeTab == "syllabus",
                onClick = onSelectSyllabus,
                modifier = Modifier.weight(1f).testTag("study_tab_syllabus"),
            )
            StudySegmentTab(
                label = "Notes & Materials",
                icon = Icons.Rounded.Description,
                selected = activeTab == "materials",
                onClick = onSelectMaterials,
                modifier = Modifier.weight(1f).testTag("study_tab_materials"),
            )
        }
    }
}

@Composable
private fun StudySegmentTab(
    label: String,
    icon: ImageVector,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Surface(
        onClick = onClick,
        modifier = modifier.heightIn(min = 48.dp),
        shape = RoundedCornerShape(12.dp),
        color = if (selected) PureWhite else Color.Transparent,
        shadowElevation = if (selected) 2.dp else 0.dp,
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = if (selected) RoyalBlue else MutedSlate,
                modifier = Modifier.size(18.dp),
            )
            Spacer(Modifier.width(6.dp))
            Text(
                text = label,
                style = MaterialTheme.typography.labelLarge,
                color = if (selected) DeepNavy else MutedSlate,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

data class ReaderDocument(
    val id: Long,
    val itemType: String, // material | pyq
    val title: String,
    val subtitle: String,
    val fileName: String,
    val fileSize: String,
    val body: String,
    val isBookmarked: Boolean = false,
)

@Composable
fun ReaderModalDialog(
    document: ReaderDocument,
    onDismiss: () -> Unit,
    onToggleBookmark: (() -> Unit)? = null,
    onDownload: () -> Unit,
    onSubmitReport: (String) -> Unit,
) {
    var zoomPercent by remember { mutableIntStateOf(100) }
    var isFullscreen by remember { mutableStateOf(false) }
    var showReportForm by remember { mutableStateOf(false) }
    var reportReason by remember { mutableStateOf("") }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false),
    ) {
        Surface(
            modifier = Modifier
                .let {
                    if (isFullscreen) it.fillMaxSize()
                    else it.fillMaxWidth(0.95f).fillMaxHeight(0.88f)
                },
            shape = if (isFullscreen) RoundedCornerShape(0.dp) else RoundedCornerShape(24.dp),
            color = MaterialTheme.colorScheme.background,
            shadowElevation = 12.dp,
        ) {
            Column(modifier = Modifier.fillMaxSize()) {
                // Header toolbar
                Surface(
                    color = PureWhite,
                    shadowElevation = 2.dp,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        modifier = Modifier
                            .statusBarsPadding()
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            IconButton(onClick = onDismiss) {
                                Icon(Icons.Rounded.Close, contentDescription = "Close reader", tint = DeepNavy)
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = document.title,
                                    style = MaterialTheme.typography.titleSmall,
                                    color = DeepNavy,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                Text(
                                    text = "${document.subtitle} • ${document.fileSize}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MutedSlate,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                            if (onToggleBookmark != null) {
                                IconButton(onClick = onToggleBookmark) {
                                    Icon(
                                        imageVector = if (document.isBookmarked) Icons.Rounded.Bookmark else Icons.Outlined.BookmarkBorder,
                                        contentDescription = if (document.isBookmarked) "Remove bookmark" else "Bookmark",
                                        tint = if (document.isBookmarked) RoyalBlue else MutedSlate,
                                    )
                                }
                            }
                            IconButton(onClick = { isFullscreen = !isFullscreen }) {
                                Icon(
                                    imageVector = if (isFullscreen) Icons.Rounded.FullscreenExit else Icons.Rounded.Fullscreen,
                                    contentDescription = if (isFullscreen) "Exit fullscreen" else "Fullscreen",
                                    tint = DeepNavy,
                                )
                            }
                        }

                        // Zoom + Download + Report bar
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                IconButton(
                                    onClick = { zoomPercent = (zoomPercent - 10).coerceAtLeast(60) },
                                ) {
                                    Icon(Icons.Rounded.RemoveCircleOutline, contentDescription = "Zoom out", tint = RoyalBlue)
                                }
                                Text(
                                    text = "$zoomPercent%",
                                    style = MaterialTheme.typography.labelMedium,
                                    fontFamily = JetBrainsMonoFontFamily,
                                    color = DeepNavy,
                                )
                                IconButton(
                                    onClick = { zoomPercent = (zoomPercent + 10).coerceAtMost(200) },
                                ) {
                                    Icon(Icons.Rounded.AddCircleOutline, contentDescription = "Zoom in", tint = RoyalBlue)
                                }
                            }
                            Row {
                                TextButton(
                                    onClick = { showReportForm = !showReportForm },
                                    modifier = Modifier.heightIn(min = 48.dp),
                                ) {
                                    Icon(Icons.Outlined.Flag, contentDescription = null, modifier = Modifier.size(16.dp), tint = DangerRed)
                                    Spacer(Modifier.width(4.dp))
                                    Text("Report", color = DangerRed)
                                }
                                TextButton(
                                    onClick = onDownload,
                                    modifier = Modifier.heightIn(min = 48.dp),
                                ) {
                                    Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(16.dp), tint = RoyalBlue)
                                    Spacer(Modifier.width(4.dp))
                                    Text("Download", color = RoyalBlue, fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }
                }

                // Inline report panel
                if (showReportForm) {
                    Surface(
                        color = DangerRedSoft,
                        modifier = Modifier.fillMaxWidth().padding(12.dp),
                        shape = RoundedCornerShape(14.dp),
                        border = BorderStroke(1.dp, DangerRed.copy(alpha = 0.25f)),
                    ) {
                        Column(
                            modifier = Modifier.padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Text("Report an issue with this document", style = MaterialTheme.typography.labelLarge, color = DangerRedDark)
                            OutlinedTextField(
                                value = reportReason,
                                onValueChange = { reportReason = it },
                                placeholder = { Text("e.g., Missing unit 4 pages, wrong semester...") },
                                singleLine = false,
                                minLines = 2,
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier.fillMaxWidth(),
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedButton(
                                    onClick = { showReportForm = false },
                                    modifier = Modifier.heightIn(min = 48.dp),
                                ) {
                                    Text("Cancel")
                                }
                                Button(
                                    onClick = {
                                        onSubmitReport(reportReason)
                                        reportReason = ""
                                        showReportForm = false
                                    },
                                    colors = ButtonDefaults.buttonColors(containerColor = DangerRed),
                                    modifier = Modifier.heightIn(min = 48.dp),
                                ) {
                                    Text("Submit Report")
                                }
                            }
                        }
                    }
                }

                // Document reader sheet
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .verticalScroll(rememberScrollState())
                        .padding(16.dp),
                ) {
                    CampusCard(
                        containerColor = PureWhite,
                        contentPadding = PaddingValues(20.dp),
                        elevation = 4.dp,
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            SoftPillBadge(
                                text = document.fileName.ifEmpty { "Study Document" },
                                icon = Icons.Rounded.PictureAsPdf,
                            )
                            SoftPillBadge(
                                text = "Offline Preview",
                                backgroundColor = AccentGreenSoft,
                                contentColor = AccentGreenText,
                            )
                        }
                        Spacer(Modifier.height(14.dp))
                        HorizontalDivider(color = BorderBlueSoft)
                        Spacer(Modifier.height(14.dp))
                        val scaledSp = (14.5f * (zoomPercent / 100f)).sp
                        val scaledLine = (23f * (zoomPercent / 100f)).sp
                        Text(
                            text = document.body.ifBlank {
                                "This document entry is stored offline in Campus Life. A live remote PDF stream requires a connected backend storage bucket."
                            },
                            fontSize = scaledSp,
                            lineHeight = scaledLine,
                            fontFamily = PlusJakartaSansFontFamily,
                            color = DeepNavy,
                        )
                    }
                }
            }
        }
    }
}
