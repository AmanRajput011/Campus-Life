package com.example.ui.screens.auth

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.ui.CampusUiState
import com.example.ui.components.*
import com.example.ui.theme.*

@Composable
private fun AuthBackdropBox(content: @Composable BoxScope.() -> Unit) {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(SoftWhiteCanvas),
    ) {
        Image(
            painter = painterResource(R.drawable.campus_backdrop),
            contentDescription = null,
            contentScale = ContentScale.Crop,
            modifier = Modifier.fillMaxSize().alpha(0.16f),
        )
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.verticalGradient(
                        listOf(
                            LightBlue.copy(alpha = 0.7f),
                            SoftWhiteCanvas.copy(alpha = 0.92f),
                            WarmCream.copy(alpha = 0.85f),
                        ),
                    ),
                ),
        )
        content()
    }
}

@Composable
fun LoginScreen(
    onLogin: (String, String, () -> Unit, (String) -> Unit) -> Unit,
    onNavigateToSignUp: () -> Unit,
    onShowMessage: (String) -> Unit,
) {
    var identifier by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var passwordVisible by remember { mutableStateOf(false) }
    var loading by remember { mutableStateOf(false) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var showForgotDialog by remember { mutableStateOf(false) }

    AuthBackdropBox {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Box(modifier = Modifier.widthIn(max = 460.dp)) {
                Surface(
                    shape = RoundedCornerShape(28.dp),
                    color = WarmCream,
                    shadowElevation = 10.dp,
                    border = BorderStroke(1.dp, BorderBlueSoft),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        modifier = Modifier.padding(horizontal = 22.dp, vertical = 24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(14.dp),
                    ) {
                        BrandLogo(size = 48.dp, showTagline = true)

                        Image(
                            painter = painterResource(R.drawable.mascot_duo_login),
                            contentDescription = "Campus Life student mascots",
                            contentScale = ContentScale.Crop,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(155.dp)
                                .clip(RoundedCornerShape(20.dp)),
                        )

                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Text(
                                text = "Welcome Back!",
                                fontFamily = FredokaFontFamily,
                                fontWeight = FontWeight.Bold,
                                fontSize = 24.sp,
                                color = DeepNavy,
                            )
                            Text(
                                text = "Sign in to access your syllabus, notes, PYQs & exam hub",
                                style = MaterialTheme.typography.bodySmall,
                                color = MutedSlate,
                                textAlign = TextAlign.Center,
                            )
                        }

                        if (errorMessage != null) {
                            Surface(
                                color = DangerRedSoft,
                                shape = RoundedCornerShape(12.dp),
                                border = BorderStroke(1.dp, DangerRed.copy(alpha = 0.25f)),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Text(
                                    text = errorMessage!!,
                                    color = DangerRedDark,
                                    style = MaterialTheme.typography.bodySmall,
                                    modifier = Modifier.padding(12.dp),
                                )
                            }
                        }

                        CampusTextField(
                            value = identifier,
                            onValueChange = {
                                identifier = it
                                errorMessage = null
                            },
                            label = "Email or Username",
                            placeholder = "student@campuslife.edu",
                            leadingIcon = Icons.Rounded.Person,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                            modifier = Modifier.testTag("login_identifier_input"),
                        )

                        CampusTextField(
                            value = password,
                            onValueChange = {
                                password = it
                                errorMessage = null
                            },
                            label = "Password",
                            placeholder = "Enter your password",
                            leadingIcon = Icons.Rounded.Lock,
                            visualTransformation = if (passwordVisible) VisualTransformation.None else PasswordVisualTransformation(),
                            trailingIcon = {
                                IconButton(onClick = { passwordVisible = !passwordVisible }) {
                                    Icon(
                                        imageVector = if (passwordVisible) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility,
                                        contentDescription = if (passwordVisible) "Hide password" else "Show password",
                                        tint = MutedSlate,
                                    )
                                }
                            },
                            modifier = Modifier.testTag("login_password_input"),
                        )

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.End,
                        ) {
                            TextButton(
                                onClick = { showForgotDialog = true },
                                modifier = Modifier.heightIn(min = 48.dp),
                            ) {
                                Text("Forgot Password?", color = RoyalBlue, style = MaterialTheme.typography.labelLarge)
                            }
                        }

                        PrimaryGradientButton(
                            text = "Login to Campus Life",
                            loading = loading,
                            leadingIcon = Icons.Rounded.Login,
                            testTag = "login_submit_button",
                            onClick = {
                                loading = true
                                errorMessage = null
                                onLogin(
                                    identifier,
                                    password,
                                    { loading = false },
                                    { err ->
                                        loading = false
                                        errorMessage = err
                                    },
                                )
                            },
                        )

                        // Quick demo fill chips
                        Column(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Text(
                                text = "Quick Fill Local Demo Accounts",
                                style = MaterialTheme.typography.labelSmall,
                                color = MutedSlate,
                            )
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                OutlinedButton(
                                    onClick = {
                                        identifier = "student@campuslife.edu"
                                        password = "student123"
                                        errorMessage = null
                                    },
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier.weight(1f).heightIn(min = 48.dp).testTag("demo_student_chip"),
                                ) {
                                    Text("Student Demo", maxLines = 1, style = MaterialTheme.typography.labelMedium)
                                }
                                OutlinedButton(
                                    onClick = {
                                        identifier = "admin@campuslife.edu"
                                        password = "admin123"
                                        errorMessage = null
                                    },
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier.weight(1f).heightIn(min = 48.dp).testTag("demo_admin_chip"),
                                ) {
                                    Text("Admin Demo", maxLines = 1, style = MaterialTheme.typography.labelMedium)
                                }
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            HorizontalDivider(modifier = Modifier.weight(1f), color = BorderBlue)
                            Text("OR", style = MaterialTheme.typography.labelSmall, color = MutedSlate)
                            HorizontalDivider(modifier = Modifier.weight(1f), color = BorderBlue)
                        }

                        OutlinedButton(
                            onClick = {
                                onShowMessage("Google Sign-In requires OAuth/Firebase provisioning on Android. Use email login or the demo accounts above.")
                            },
                            shape = RoundedCornerShape(16.dp),
                            border = BorderStroke(1.dp, BorderBlue),
                            colors = ButtonDefaults.outlinedButtonColors(containerColor = PureWhite),
                            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp).testTag("google_signin_button"),
                        ) {
                            Icon(Icons.Rounded.AccountCircle, contentDescription = null, tint = RoyalBlue)
                            Spacer(Modifier.width(8.dp))
                            Text("Continue with Google", color = DeepNavy, fontWeight = FontWeight.SemiBold)
                        }

                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.Center,
                        ) {
                            Text("New to Campus Life?", style = MaterialTheme.typography.bodySmall, color = MutedSlate)
                            TextButton(
                                onClick = onNavigateToSignUp,
                                modifier = Modifier.heightIn(min = 48.dp).testTag("goto_signup_button"),
                            ) {
                                Text("Create Account", color = RoyalBlue, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }
        }
    }

    if (showForgotDialog) {
        AlertDialog(
            onDismissRequest = { showForgotDialog = false },
            icon = { Icon(Icons.Rounded.MailOutline, contentDescription = null, tint = RoyalBlue) },
            title = { Text("Reset Password") },
            text = {
                Text(
                    "Password reset emails require a connected backend mail server. In this offline Android edition, use the demo accounts (student@campuslife.edu / student123 or admin@campuslife.edu / admin123) or create a new local account.",
                )
            },
            confirmButton = {
                Button(onClick = { showForgotDialog = false }) { Text("Got It") }
            },
        )
    }
}

@Composable
fun RegisterScreen(
    onRegister: (String, String, String, String, () -> Unit, (String) -> Unit) -> Unit,
    onNavigateToLogin: () -> Unit,
) {
    var fullName by remember { mutableStateOf("") }
    var username by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var confirmPassword by remember { mutableStateOf("") }
    var showPassword by remember { mutableStateOf(false) }
    var loading by remember { mutableStateOf(false) }
    var errorMessage by remember { mutableStateOf<String?>(null) }

    AuthBackdropBox {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Surface(
                shape = RoundedCornerShape(28.dp),
                color = WarmCream,
                shadowElevation = 10.dp,
                border = BorderStroke(1.dp, BorderBlueSoft),
                modifier = Modifier.widthIn(max = 460.dp).fillMaxWidth(),
            ) {
                Column(
                    modifier = Modifier.padding(horizontal = 22.dp, vertical = 24.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    BrandLogo(size = 44.dp, showTagline = true)
                    Text(
                        text = "Create Student Account",
                        fontFamily = FredokaFontFamily,
                        fontWeight = FontWeight.Bold,
                        fontSize = 22.sp,
                        color = DeepNavy,
                    )
                    Text(
                        text = "Personalize notes, PYQs & alerts for your semester",
                        style = MaterialTheme.typography.bodySmall,
                        color = MutedSlate,
                        textAlign = TextAlign.Center,
                    )

                    if (errorMessage != null) {
                        Surface(
                            color = DangerRedSoft,
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text(
                                text = errorMessage!!,
                                color = DangerRedDark,
                                style = MaterialTheme.typography.bodySmall,
                                modifier = Modifier.padding(12.dp),
                            )
                        }
                    }

                    CampusTextField(
                        value = fullName,
                        onValueChange = { fullName = it; errorMessage = null },
                        label = "Full Name",
                        placeholder = "Aarav Sharma",
                        leadingIcon = Icons.Rounded.Badge,
                        modifier = Modifier.testTag("signup_name_input"),
                    )
                    CampusTextField(
                        value = username,
                        onValueChange = { username = it },
                        label = "Username (Optional)",
                        placeholder = "aarav_cse",
                        leadingIcon = Icons.Rounded.AlternateEmail,
                    )
                    CampusTextField(
                        value = email,
                        onValueChange = { email = it; errorMessage = null },
                        label = "College Email",
                        placeholder = "you@college.edu",
                        leadingIcon = Icons.Rounded.Email,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                        modifier = Modifier.testTag("signup_email_input"),
                    )
                    CampusTextField(
                        value = password,
                        onValueChange = { password = it; errorMessage = null },
                        label = "Password",
                        placeholder = "At least 6 characters",
                        leadingIcon = Icons.Rounded.Lock,
                        visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                        trailingIcon = {
                            IconButton(onClick = { showPassword = !showPassword }) {
                                Icon(
                                    if (showPassword) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility,
                                    contentDescription = "Toggle password",
                                    tint = MutedSlate,
                                )
                            }
                        },
                        modifier = Modifier.testTag("signup_password_input"),
                    )
                    CampusTextField(
                        value = confirmPassword,
                        onValueChange = { confirmPassword = it; errorMessage = null },
                        label = "Confirm Password",
                        placeholder = "Re-enter password",
                        leadingIcon = Icons.Rounded.VerifiedUser,
                        visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                        modifier = Modifier.testTag("signup_confirm_input"),
                    )

                    Spacer(Modifier.height(4.dp))
                    PrimaryGradientButton(
                        text = "Create Account & Continue",
                        loading = loading,
                        leadingIcon = Icons.Rounded.PersonAdd,
                        testTag = "signup_submit_button",
                        onClick = {
                            if (password != confirmPassword) {
                                errorMessage = "Passwords do not match."
                                return@PrimaryGradientButton
                            }
                            loading = true
                            onRegister(
                                fullName,
                                username,
                                email,
                                password,
                                { loading = false },
                                { err ->
                                    loading = false
                                    errorMessage = err
                                },
                            )
                        },
                    )

                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("Already have an account?", style = MaterialTheme.typography.bodySmall, color = MutedSlate)
                        TextButton(
                            onClick = onNavigateToLogin,
                            modifier = Modifier.heightIn(min = 48.dp),
                        ) {
                            Text("Sign In", color = RoyalBlue, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun OnboardingScreen(
    uiState: CampusUiState,
    onComplete: (
        universityId: Long,
        collegeId: Long?,
        courseId: Long,
        branchId: Long?,
        academicYearId: Long,
        semesterId: Long,
        fullName: String,
        gender: String?,
        academicSession: String,
    ) -> Unit,
    onLogout: () -> Unit,
) {
    var step by remember { mutableIntStateOf(1) }
    var selectedUniversityId by remember(uiState.universities) {
        mutableStateOf(uiState.activeUser?.universityId ?: uiState.universities.firstOrNull()?.id)
    }
    var selectedCollegeId by remember(uiState.colleges) {
        mutableStateOf(uiState.activeUser?.collegeId ?: uiState.colleges.firstOrNull()?.id)
    }
    var selectedCourseId by remember(uiState.courses) {
        mutableStateOf(uiState.activeUser?.courseId ?: uiState.courses.firstOrNull()?.id)
    }
    var selectedBranchId by remember(uiState.branches) {
        mutableStateOf(uiState.activeUser?.branchId ?: uiState.branches.firstOrNull()?.id)
    }
    var selectedYearId by remember(uiState.academicYears, selectedCourseId) {
        mutableStateOf(
            uiState.activeUser?.academicYearId
                ?: uiState.academicYears.firstOrNull { it.courseId == selectedCourseId }?.id,
        )
    }
    var selectedSemesterId by remember(uiState.semesters, selectedYearId) {
        mutableStateOf(
            uiState.activeUser?.semesterId
                ?: uiState.semesters.firstOrNull { it.academicYearId == selectedYearId }?.id,
        )
    }
    var fullName by remember(uiState.activeUser) { mutableStateOf(uiState.activeUser?.fullName ?: "") }
    var gender by remember(uiState.activeUser) { mutableStateOf(uiState.activeUser?.gender) }
    var session by remember(uiState.activeUser) { mutableStateOf(uiState.activeUser?.academicSession ?: "2025-26") }

    val filteredColleges = uiState.colleges.filter { it.universityId == selectedUniversityId }
    val filteredCourses = uiState.courses.filter { it.universityId == selectedUniversityId }
    val selectedCourse = uiState.courses.firstOrNull { it.id == selectedCourseId }
    val filteredBranches = uiState.branches.filter { it.courseId == selectedCourseId }
    val filteredYears = uiState.academicYears.filter { it.courseId == selectedCourseId }
    val filteredSemesters = uiState.semesters.filter { it.academicYearId == selectedYearId }

    val canAdvance = when (step) {
        1 -> selectedUniversityId != null
        2 -> selectedCourseId != null
        3 -> selectedCourse?.hasBranches != true || selectedBranchId != null
        4 -> selectedYearId != null && selectedSemesterId != null
        else -> fullName.trim().length >= 2
    }

    AuthBackdropBox {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .verticalScroll(rememberScrollState())
                .padding(20.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Surface(
                shape = RoundedCornerShape(28.dp),
                color = PureWhite,
                shadowElevation = 8.dp,
                border = BorderStroke(1.dp, BorderBlueSoft),
                modifier = Modifier.widthIn(max = 520.dp).fillMaxWidth(),
            ) {
                Column(
                    modifier = Modifier.padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        BrandLogo(size = 38.dp, subtitle = "Step $step of 5")
                        TextButton(onClick = onLogout, modifier = Modifier.heightIn(min = 48.dp)) {
                            Text("Sign Out", color = MutedSlate)
                        }
                    }

                    // Progress indicator
                    LinearProgressIndicator(
                        progress = { step / 5f },
                        color = RoyalBlue,
                        trackColor = LightBlue,
                        modifier = Modifier.fillMaxWidth().height(8.dp).clip(RoundedCornerShape(99.dp)),
                    )

                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Image(
                            painter = painterResource(R.drawable.mascot_robot_helper),
                            contentDescription = "Onboarding guide mascot",
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.size(64.dp).clip(CircleShape),
                        )
                        Column {
                            Text(
                                text = when (step) {
                                    1 -> "Choose your University & College"
                                    2 -> "Select your Degree / Course"
                                    3 -> "Pick your Branch / Stream"
                                    4 -> "Academic Year & Semester"
                                    else -> "Personal Details & Confirm"
                                },
                                style = MaterialTheme.typography.titleMedium,
                                color = DeepNavy,
                            )
                            Text(
                                text = when (step) {
                                    1 -> "We'll align syllabus and exams to your university."
                                    2 -> "Choose the program you're currently enrolled in."
                                    3 -> "Get branch-specific subjects and question banks."
                                    4 -> "Each academic year strictly pairs its two semesters."
                                    else -> "Almost ready! Review your setup before entering."
                                },
                                style = MaterialTheme.typography.bodySmall,
                                color = MutedSlate,
                            )
                        }
                    }

                    HorizontalDivider(color = BorderBlueSoft)

                    when (step) {
                        1 -> {
                            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                uiState.universities.forEach { uni ->
                                    SelectionCard(
                                        title = uni.name,
                                        subtitle = "${uni.shortName} • ${uni.city}, ${uni.state}",
                                        selected = selectedUniversityId == uni.id,
                                        onClick = {
                                            selectedUniversityId = uni.id
                                            selectedCollegeId = uiState.colleges.firstOrNull { it.universityId == uni.id }?.id
                                            selectedCourseId = uiState.courses.firstOrNull { it.universityId == uni.id }?.id
                                        },
                                    )
                                }
                                if (filteredColleges.isNotEmpty()) {
                                    Text("Select College (Optional)", style = MaterialTheme.typography.labelLarge, color = DeepNavy)
                                    CompactDropdownSelector(
                                        label = "College",
                                        selectedLabel = filteredColleges.firstOrNull { it.id == selectedCollegeId }?.name ?: "Choose college",
                                        options = filteredColleges,
                                        optionLabel = { "${it.name} (${it.city})" },
                                        onSelect = { selectedCollegeId = it.id },
                                    )
                                }
                            }
                        }
                        2 -> {
                            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                filteredCourses.forEach { course ->
                                    SelectionCard(
                                        title = course.name,
                                        subtitle = "${course.shortName} • ${course.durationYears} Years • ${course.totalSemesters} Semesters",
                                        selected = selectedCourseId == course.id,
                                        onClick = {
                                            selectedCourseId = course.id
                                            selectedBranchId = if (course.hasBranches) {
                                                uiState.branches.firstOrNull { it.courseId == course.id }?.id
                                            } else null
                                            val firstYear = uiState.academicYears.firstOrNull { it.courseId == course.id }
                                            selectedYearId = firstYear?.id
                                            selectedSemesterId = uiState.semesters.firstOrNull { it.academicYearId == firstYear?.id }?.id
                                        },
                                    )
                                }
                            }
                        }
                        3 -> {
                            if (selectedCourse?.hasBranches != true || filteredBranches.isEmpty()) {
                                CampusCard(containerColor = AccentGreenSoft, borderColor = AccentGreen.copy(alpha = 0.4f)) {
                                    Text(
                                        text = "${selectedCourse?.shortName ?: "This course"} doesn't require branch selection. Tap Next to continue!",
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = AccentGreenText,
                                    )
                                }
                            } else {
                                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                    filteredBranches.forEach { branch ->
                                        SelectionCard(
                                            title = branch.name,
                                            subtitle = branch.shortName,
                                            selected = selectedBranchId == branch.id,
                                            onClick = { selectedBranchId = branch.id },
                                        )
                                    }
                                }
                            }
                        }
                        4 -> {
                            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                Text("Academic Year", style = MaterialTheme.typography.labelLarge, color = DeepNavy)
                                filteredYears.forEach { yr ->
                                    SelectionCard(
                                        title = yr.label,
                                        subtitle = "Semesters ${yr.yearNumber * 2 - 1} & ${yr.yearNumber * 2}",
                                        selected = selectedYearId == yr.id,
                                        onClick = {
                                            selectedYearId = yr.id
                                            selectedSemesterId = uiState.semesters.firstOrNull { it.academicYearId == yr.id }?.id
                                        },
                                    )
                                }
                                if (filteredSemesters.isNotEmpty()) {
                                    Text("Semester", style = MaterialTheme.typography.labelLarge, color = DeepNavy)
                                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                        filteredSemesters.forEach { sem ->
                                            SelectablePillChip(
                                                label = sem.label,
                                                selected = selectedSemesterId == sem.id,
                                                onClick = { selectedSemesterId = sem.id },
                                                modifier = Modifier.weight(1f),
                                            )
                                        }
                                    }
                                }
                            }
                        }
                        5 -> {
                            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                CampusTextField(
                                    value = fullName,
                                    onValueChange = { fullName = it },
                                    label = "Full Name",
                                    leadingIcon = Icons.Rounded.Person,
                                )
                                CampusTextField(
                                    value = session,
                                    onValueChange = { session = it },
                                    label = "Academic Session",
                                    placeholder = "2025-26",
                                    leadingIcon = Icons.Rounded.CalendarToday,
                                )
                                Text("Avatar Preference / Gender (Optional)", style = MaterialTheme.typography.labelLarge, color = DeepNavy)
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                ) {
                                    listOf("male" to "Male", "female" to "Female", "other" to "Other").forEach { (key, label) ->
                                        SelectablePillChip(
                                            label = label,
                                            selected = gender == key,
                                            onClick = { gender = key },
                                            modifier = Modifier.weight(1f),
                                        )
                                    }
                                }
                                CampusCard(containerColor = LightBlueSoft, borderColor = BorderBlue) {
                                    Text("Summary", style = MaterialTheme.typography.labelLarge, color = RoyalBlue)
                                    Spacer(Modifier.height(4.dp))
                                    val uni = uiState.universities.firstOrNull { it.id == selectedUniversityId }?.shortName ?: "-"
                                    val cr = selectedCourse?.shortName ?: "-"
                                    val br = uiState.branches.firstOrNull { it.id == selectedBranchId }?.shortName
                                    val sem = uiState.semesters.firstOrNull { it.id == selectedSemesterId }?.label ?: "-"
                                    Text(
                                        text = listOfNotNull(uni, cr, br, sem).joinToString(" • "),
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = DeepNavy,
                                        fontWeight = FontWeight.SemiBold,
                                    )
                                }
                            }
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        if (step > 1) {
                            OutlinedButton(
                                onClick = { step-- },
                                shape = RoundedCornerShape(14.dp),
                                modifier = Modifier.weight(0.4f).heightIn(min = 48.dp),
                            ) {
                                Text("Back")
                            }
                        }
                        Box(modifier = Modifier.weight(if (step > 1) 0.6f else 1f)) {
                            PrimaryGradientButton(
                                text = if (step == 5) "Finish Setup" else "Next Step",
                                enabled = canAdvance,
                                testTag = "onboarding_next_button",
                                onClick = {
                                    if (step < 5) {
                                        step++
                                    } else {
                                        val uniId = selectedUniversityId ?: return@PrimaryGradientButton
                                        val crId = selectedCourseId ?: return@PrimaryGradientButton
                                        val yrId = selectedYearId ?: return@PrimaryGradientButton
                                        val semId = selectedSemesterId ?: return@PrimaryGradientButton
                                        onComplete(
                                            uniId,
                                            selectedCollegeId,
                                            crId,
                                            if (selectedCourse?.hasBranches == true) selectedBranchId else null,
                                            yrId,
                                            semId,
                                            fullName,
                                            gender,
                                            session,
                                        )
                                    }
                                },
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SelectionCard(
    title: String,
    subtitle: String,
    selected: Boolean,
    onClick: () -> Unit,
) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(16.dp),
        color = if (selected) LightBlue else PureWhite,
        border = BorderStroke(if (selected) 2.dp else 1.dp, if (selected) RoyalBlue else BorderBlue),
        modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp),
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Icon(
                imageVector = if (selected) Icons.Rounded.CheckCircle else Icons.Outlined.Circle,
                contentDescription = null,
                tint = if (selected) RoyalBlue else BorderBlue,
            )
            Column(modifier = Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.titleSmall, color = DeepNavy)
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MutedSlate)
            }
        }
    }
}
