export const CAMPUS_ASSETS = {
  backdrop: '/src/assets/images/campus_backdrop_1798089606075.jpg',
  mascotDuo: '/src/assets/images/mascot_duo_login_1798089610577.jpg',
  studentAvatar: '/src/assets/images/mascot_student_avatar_1798089611823.jpg',
  studentAvatarMale: '/src/assets/images/mascot_student_avatar_1798089611823.jpg',
  studentAvatarFemale: '/src/assets/images/mascot_student_female_1798191886057.jpg',
  studentAvatarNeutral: '/src/assets/images/mascot_student_neutral_1798191884317.jpg',
  robotHelper: '/src/assets/images/mascot_robot_helper_1798089609755.jpg',
  booksMug: '/src/assets/images/campus_books_mug_1798089612840.jpg',
  laptopDesk: '/src/assets/images/campus_laptop_desk_1798089610751.jpg',
  studyMaterialsEmpty: '/src/assets/images/study_materials_empty_1798187718112.jpg',
  welcomeCommunity3d: '/src/assets/images/welcome_community_3d_1798280173723.jpg',
  welcomeHoodieRobot3d: '/src/assets/images/welcome_hoodie_robot_3d_1798280786089.jpg',
  contributorsTeam3d: '/src/assets/images/contributors_team_3d_1798280174750.jpg',
} as const;

export interface WelcomeAvatarAsset {
  src: string;
  fallbackSrc: string;
  alt: string;
}

/**
 * Resolves the dashboard welcome banner avatar purely from the student's
 * registered profile gender (never inferred from name).
 */
export function getWelcomeAvatar(gender?: string | null): WelcomeAvatarAsset {
  const normalized = typeof gender === 'string' ? gender.trim().toLowerCase() : '';

  if (normalized === 'male' || normalized === 'm' || normalized === 'boy' || normalized === 'man') {
    return {
      src: CAMPUS_ASSETS.studentAvatarMale,
      fallbackSrc: CAMPUS_ASSETS.studentAvatarNeutral,
      alt: 'Campus Life male student mascot',
    };
  }

  if (
    normalized === 'female' ||
    normalized === 'f' ||
    normalized === 'girl' ||
    normalized === 'woman'
  ) {
    return {
      src: CAMPUS_ASSETS.studentAvatarFemale,
      fallbackSrc: CAMPUS_ASSETS.studentAvatarNeutral,
      alt: 'Campus Life female student mascot',
    };
  }

  return {
    src: CAMPUS_ASSETS.studentAvatarNeutral,
    fallbackSrc: CAMPUS_ASSETS.studentAvatarNeutral,
    alt: 'Campus Life student mascot',
  };
}

