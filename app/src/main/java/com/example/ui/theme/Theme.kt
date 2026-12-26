package com.example.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import com.example.data.model.AppearanceMode

private val CampusLightColorScheme = lightColorScheme(
    primary = RoyalBlue,
    onPrimary = PureWhite,
    primaryContainer = LightBlue,
    onPrimaryContainer = RoyalBlueDark,
    secondary = DeepNavy,
    onSecondary = PureWhite,
    secondaryContainer = LightBlueSoft,
    onSecondaryContainer = DeepNavy,
    tertiary = AccentOrange,
    onTertiary = PureWhite,
    tertiaryContainer = AccentOrangeSoft,
    onTertiaryContainer = AccentOrangeDark,
    background = SoftWhiteCanvas,
    onBackground = DeepNavy,
    surface = PureWhite,
    onSurface = DeepNavy,
    surfaceVariant = LightBlue,
    onSurfaceVariant = MutedSlate,
    outline = BorderBlue,
    outlineVariant = BorderBlueSoft,
    error = DangerRed,
    onError = PureWhite,
    errorContainer = DangerRedSoft,
    onErrorContainer = DangerRedDark,
)

private val CampusReadingColorScheme = CampusLightColorScheme.copy(
    background = CalmReadingCanvas,
    surface = CalmReadingSurface,
    surfaceVariant = BorderBlueSoft,
)

val CampusShapes = Shapes(
    small = RoundedCornerShape(10.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(20.dp),
    extraLarge = RoundedCornerShape(24.dp),
)

@Composable
fun CampusLifeTheme(
    appearance: AppearanceMode = AppearanceMode.LIGHT,
    content: @Composable () -> Unit,
) {
    val scheme = when (appearance) {
        AppearanceMode.READING -> CampusReadingColorScheme
        AppearanceMode.LIGHT, AppearanceMode.SYSTEM -> CampusLightColorScheme
    }

    MaterialTheme(
        colorScheme = scheme,
        typography = CampusTypography,
        shapes = CampusShapes,
        content = content,
    )
}
