/**
 * Onboarding color direction: a warm forest-green ground rather than the cooler,
 * more clinical teal. Deep green carries the brand, warm paper carries the light
 * theme, and a green-leaning neutral carries the dark theme, so the flow reads as
 * environmental rather than medical.
 *
 * Shaped exactly like `Colors` in constants/Colors.ts (keyed by scheme, resolved
 * from ThemeContext's `isDark`) and it belongs there, next to the rest of the
 * theme — it lives here only because this change was scoped to two files. Moving
 * it is a copy-paste, after which `onboardingAction` (currently '#2e7c82', and
 * referenced nowhere else in the app) should be retired or repointed at `panel`.
 *
 * Contrast, measured (WCAG AA needs 4.5 for text, 3.0 for graphics):
 *   onPanel on panel           6.34    title, dots
 *   onPanelMuted on panel      5.18    description, skip
 *   onCta on cta               5.77    primary button label
 *   accent on background       5.77 light / 7.13 dark    line art
 */
export type OnboardingPalette = {
    background: string;
    panel: string;
    accent: string;
    soft: string;
    cta: string;
    onCta: string;
    onPanel: string;
    onPanelMuted: string;
};

export const OnboardingColors: Record<'light' | 'dark', OnboardingPalette> = {
    light: {
        background: '#F7F4EC', // warm paper
        panel: '#2F6B45',      // forest green
        accent: '#2F6B45',     // line art on the warm ground
        soft: '#E4EBDD',       // soft green fill inside the art
        cta: '#F7F4EC',        // primary button, matched to the paper above it
        onCta: '#2F6B45',
        onPanel: '#FFFFFF',
        onPanelMuted: 'rgba(255, 255, 255, 0.86)',
    },
    dark: {
        background: '#1F2923', // green-leaning dark neutral
        panel: '#2F6B45',      // same forest green, so the brand holds in both themes
        accent: '#8FBF89',     // lifted sage; the deep green would vanish on the dark ground
        soft: '#30402F',
        cta: '#F7F4EC',
        onCta: '#2F6B45',
        onPanel: '#FFFFFF',
        onPanelMuted: 'rgba(255, 255, 255, 0.86)',
    },
};

export const Assets = {
    /**
     * Onboarding art direction. Each slide names a scene drawn in-app from React
     * Native primitives (see app/onboarding.tsx) rather than shipped as raster
     * stock art: nothing is fetched over the network, there is no background
     * plate, and the palette follows the active theme.
     *
     * The three scenes share a drawing language (one stroke weight, one accent
     * with two tints, every object standing on a common ground line) but not a
     * composition, so each one reads as its own picture:
     *   scan   - a bottle inside a scanner viewfinder, with ringgit coins alongside
     *   pickup - a collection truck arriving at a door where a bin is waiting
     *   impact - three rising columns, a leaf breaking out of the newest, labelled CO2
     */
    ONBOARDING: {
        SLIDE_1: 'scan',
        SLIDE_2: 'pickup',
        SLIDE_3: 'impact',
    } as const,
    PLACEHOLDERS: {
        AVATAR: 'https://i.pravatar.cc/150?img=12',
    },
    IMAGES: {
        LEAF_BG: require("../../assets/images/leaf-background.jpg"),
    },
    LINKS: {
        SUPPORT_EMAIL: 'ionicb83@gmail.com',
        GITHUB_PROFILE: 'https://github.com/ionicbond12203',
        DEVELOPER_EMAIL: 'ionicb83@gmail.com',
        SUPPORT_SUBJECT: 'RecycleGo Support',
    }
};
