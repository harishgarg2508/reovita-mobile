  import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
  import { useQueryClient } from '@tanstack/react-query';
  import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
  import { useCallback, useEffect, useId, useRef, useState, type ComponentRef } from 'react';
import { Animated, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
  import { useSafeAreaInsets } from 'react-native-safe-area-context';

  import { queryKeys } from '@shared/api';
  import { useHome } from '@entities/home';
  import { useProfileCompleteness, type OnboardingStepKey } from '@entities/profile';
  import { useBiologicalAge } from '@entities/biological-age';
  import { stepHref, type OnboardingStepNumber } from '@features/onboarding-step';
import { useSyncBriefingLocation } from '@features/briefing-location';
import { QUICK_ACCESS_LIMIT, QuickAccessPicker, quickAccessItem, useQuickAccess, type QuickAccessItem } from '@features/quick-access';
  import { bmi, FamilyHealthSummary, useProfileStepSaved } from '@features/profile-details';
  import { useAccountProfiles, useActiveProfile, useIsFamilyView } from '@features/profile-switch';
import { SOCIAL_HOME } from '@features/social';
import { useMyHandle, useSocialUnread } from '@entities/social';
  import { PullIndicator, usePullToRefresh } from '@shared/ui/pull-to-refresh';
  import { SCORE_ZONES, useConditionGroups, type ConditionAwareness, type IndicatorLevel } from '@entities/score';
  import { useNotificationStream, useUnreadCount } from '@entities/notification';
  import { USE_NATIVE_DRIVER } from '@shared/lib';
  import { useIsOffline } from '@shared/lib/network-status';
  import { BottomSheet } from '@shared/ui/bottom-sheet';
  import { ProgressBar } from '@shared/ui/progress-bar';
  import { Skeleton } from '@shared/ui/skeleton';
import { goBackOr } from '@shared/ui/screen-back/screen-back-button';
import { StackIn } from '@shared/ui/stack-in';
  import { Gap, Rule, Type, usePalette, useResolvedScheme } from '@shared/ui/theme';
  import { PremiumBadge, useSubscription } from '@entities/subscription';

  // Colours for the two themes, taken from the dashboard designs.
  const DARK = {
    bg: '#0F1115',
    card: '#181B20',
    border: '#2A2E37',
    glassCard: 'rgba(24, 34, 31, 0.68)',
    glassBorder: 'rgba(111, 208, 140, 0.18)',
    text: '#FFFFFF',
    muted: '#9CA3AF',
    iconBg: '#21252C',
    purple: '#1F6F3F',
    lime: '#D4FF3F',
    red: '#E34255',
    redSoft: '#2C161B',
    redBorder: '#57222B',
    track: '#2A2E37',
  };
  const LIGHT = {
    bg: '#F6F1E7',
    card: '#FBF8F1',
    border: '#DDD3BF',
    glassCard: 'rgba(255, 255, 255, 0.72)',
    glassBorder: 'rgba(40, 100, 69, 0.12)',
    text: '#14121C',
    muted: '#6E6A82',
    iconBg: '#E6F2EA',
    purple: '#1F6F3F',
    lime: '#B8F000',
    red: '#E34255',
    redSoft: '#FDEEF0',
    redBorder: '#F9CBD2',
    track: '#EEECF6',
  };
  type Palette = typeof DARK;

  function Card({ p, children, style }: { p: Palette; children: React.ReactNode; style?: object }) {
    return <View style={[styles.card, { backgroundColor: p.glassCard, borderColor: p.glassBorder }, style]}>{children}</View>;
  }


  interface ToolCardProps {
    p: Palette;
    icon: keyof typeof Ionicons.glyphMap;
    // An icon from the Material Community set, used when Ionicons has no matching glyph (it takes the place of `icon`).
    mciIcon?: keyof typeof MaterialCommunityIcons.glyphMap;
    iconBg: string;
    iconColor: string;
    title: string;
    badge?: { text: string; bg: string; color: string };
    subtitle: string;
    right?: React.ReactNode;
    // true: no chevron at the right edge (the row shows only what `right` holds).
    noChevron?: boolean;
    onPress: () => void;
    label?: string;
  }

  function ToolCard({ p, icon, mciIcon, iconBg, iconColor, title, badge, subtitle, right, noChevron, onPress, label }: ToolCardProps) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label ?? title}
        onPress={onPress}
        style={({ pressed }) => [
          styles.toolCard,
          {
            backgroundColor: p.glassCard,
            borderColor: p.glassBorder,
            opacity: pressed ? 0.6 : 1,
            transform: [{ scale: pressed ? 0.99 : 1 }],
          },
        ]}>
        {/* Left Icon Tile */}
        <View style={[styles.toolIconTile, { backgroundColor: iconBg }]}>
          {mciIcon ? <MaterialCommunityIcons name={mciIcon} size={26} color={iconColor} /> : <Ionicons name={icon} size={24} color={iconColor} />}
        </View>

        {/* Center Details */}
        <View style={styles.toolContent}>
          <View style={styles.toolTitleRow}>
            <Text style={[styles.toolTitle, { color: p.text }]}>{title}</Text>
            {badge ? (
              <View style={[styles.toolBadge, { backgroundColor: badge.bg }]}>
                <Text style={[styles.toolBadgeText, { color: badge.color }]}>{badge.text}</Text>
              </View>
            ) : null}
          </View>
          <Text style={[styles.toolSubtitle, { color: p.muted }]}>
            {subtitle}
          </Text>
        </View>

        {/* Right Element + Chevron */}
        <View style={styles.toolRightRow}>
          {right}
          {noChevron ? null : <Ionicons name="chevron-forward" size={18} color={p.muted} />}
        </View>
      </Pressable>
    );
  }

  // The count shown on a row: nothing for none, the number up to 9, then 10+, 20+, 30+ and so on in steps of ten.
  function countLabel(count: number): string {
    return count < 10 ? String(count) : `${Math.floor(count / 10) * 10}+`;
  }

  // Biological age from the onboarding details. An estimate for the user's own tracking, not a measurement.
  function BiologicalAgeCard({ scheme }: { scheme: 'light' | 'dark' }) {
    const router = useRouter();
    const { result, isLoading } = useBiologicalAge();
    const [infoOpen, setInfoOpen] = useState(false);
    if (isLoading) return <Skeleton height={150} />;

    const light = scheme === 'light';
    const headingColor = light ? '#18392B' : '#F5FAF7';
    const ink = light ? '#18392B' : '#F5FAF7';
    const muted = light ? '#496555' : 'rgba(229, 244, 235, 0.78)';
    const factorsBg = light ? '#E2ECDF' : 'rgba(255, 255, 255, 0.08)';
    const factorsBorder = light ? 'transparent' : 'rgba(111, 208, 140, 0.16)';
    const positiveColor = light ? '#923C34' : '#FCA5A5';
    const negativeColor = light ? '#286445' : '#A7F3D0';
    const actionColor = light ? '#286445' : '#6FD08C';

    const topFactors = result?.factors.slice(0, 3) ?? [];
    let line = 'Add your birth year to see your biological age.';
    if (result) {
      if (Math.abs(result.difference) < 1) line = `Close to your age of ${result.chronologicalAge}.`;
      else if (result.difference < 0) line = `About ${-result.difference} years younger than your age of ${result.chronologicalAge}.`;
      else line = `About ${result.difference} years older than your age of ${result.chronologicalAge}.`;
    }

    const cardInner = result ? (
      <>
        <View style={bioStyles.valueRow}>
          <Text style={[bioStyles.value, { color: ink }]}>{result.biologicalAge}</Text>
          <Text style={[bioStyles.unit, { color: muted }]}>years</Text>
        </View>
        <Text style={[bioStyles.line, { color: muted }]}>{line}</Text>
        {topFactors.length > 0 ? (
          <View style={[bioStyles.factors, { backgroundColor: factorsBg, borderColor: factorsBorder, borderWidth: light ? 0 : 1 }]}>
            <Text style={[bioStyles.factorsTitle, { color: ink }]}>What moves it</Text>
            {topFactors.map((f) => (
              <View key={f.label} style={bioStyles.factorRow}>
                <Text style={[bioStyles.factorLabel, { color: ink }]}>{f.label}</Text>
                <Text style={[bioStyles.factorYears, { color: f.years > 0 ? positiveColor : negativeColor }]}>
                  {`${f.years > 0 ? '+' : ''}${f.years} yr`}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
        <Text style={[bioStyles.note, { color: muted }]}>
          {`Based on ${result.detailsUsed} of ${result.detailsTotal} details you entered.` + (result.missingDetails.length ? ` Not entered yet: ${result.missingDetails.join(", ")}.` : "") + " An estimate for your own tracking, not a medical measurement."}
        </Text>
      </>
    ) : (
      <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/onboarding/step-1', params: { edit: 'true' } })}>
        <Text style={[bioStyles.line, { color: muted }]}>{line}</Text>
        <Text style={[bioStyles.action, { color: actionColor }]}>Add details</Text>
      </Pressable>
    );

    return (
      <View style={designStyles.overviewSection}>
        <View style={bioStyles.headingRow}>
          <Text style={[designStyles.glassSectionHeading, { color: headingColor }]}>Biological age</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="How biological age is calculated" hitSlop={10} onPress={() => setInfoOpen(true)} style={[bioStyles.infoBtn, { borderColor: headingColor }]}>
            <Ionicons name="information-circle-outline" size={15} color={headingColor} />
          </Pressable>
        </View>
        {light ? (
          <View style={[bioStyles.card, { backgroundColor: 'rgba(250, 253, 248, 0.62)', borderColor: 'rgba(40, 100, 69, 0.16)', borderWidth: 1 }]}>
            {cardInner}
          </View>
        ) : (
          <GlassCard scheme={scheme} style={bioStyles.card}>
            {cardInner}
          </GlassCard>
        )}
        <BottomSheet visible={infoOpen} onClose={() => setInfoOpen(false)} dragHandleOnly>
          <BioInfoContent onClose={() => setInfoOpen(false)} />
        </BottomSheet>
      </View>
    );
  }

  function BmiToolCard({ p, scheme }: { p: Palette; scheme: 'light' | 'dark' }) {
    const router = useRouter();
    const basics = useProfileStepSaved(1);
    const d = basics.data ?? {};
    const value = bmi(d.height_cm, d.weight_kg);
    const numeric = value !== null ? Number(value) : null;

    let badgeText = 'Healthy';
    let badgeBg = scheme === 'dark' ? '#0F3522' : '#DCFCE7';
    let badgeColor = scheme === 'dark' ? '#4ADE80' : '#15803D';
    let subtitle = 'Healthy weight range';

    if (numeric === null) {
      badgeText = 'Set up';
      badgeBg = scheme === 'dark' ? '#13344F' : '#E0F2FE';
      badgeColor = scheme === 'dark' ? '#38BDF8' : '#0369A1';
      subtitle = 'Add height and weight';
    } else if (numeric < 18.5) {
      badgeText = 'Below';
      badgeBg = scheme === 'dark' ? '#443209' : '#FEF3C7';
      badgeColor = scheme === 'dark' ? '#FBBF24' : '#B45309';
      subtitle = 'Below healthy range';
    } else if (numeric < 25) {
      badgeText = 'Healthy';
      badgeBg = scheme === 'dark' ? '#0F3522' : '#DCFCE7';
      badgeColor = scheme === 'dark' ? '#4ADE80' : '#15803D';
      subtitle = 'Healthy weight range';
    } else if (numeric < 30) {
      badgeText = 'Above';
      badgeBg = scheme === 'dark' ? '#3D1E0C' : '#FED7AA';
      badgeColor = scheme === 'dark' ? '#FB923C' : '#C2410C';
      subtitle = 'Above healthy range';
    } else {
      badgeText = 'High';
      badgeBg = scheme === 'dark' ? '#3D1822' : '#FEE2E2';
      badgeColor = scheme === 'dark' ? '#FB7185' : '#B91C1C';
      subtitle = 'Well above healthy range';
    }

    return (
      <ToolCard
        p={p}
        icon="accessibility-outline"
        iconBg={scheme === 'dark' ? '#0D2E1C' : '#E6F9F0'}
        iconColor={scheme === 'dark' ? '#34D399' : '#059669'}
        title="BMI"
        badge={{ text: badgeText, bg: badgeBg, color: badgeColor }}
        subtitle={subtitle}
        right={numeric !== null ? <Text style={[styles.toolBigValue, { color: p.text }]}>{value}</Text> : null}
        onPress={() => router.push({ pathname: '/onboarding/step-1', params: { edit: 'true' } })}
        label="Body mass index. Open basic details"
      />
    );
  }

  // Pulses the critical banner's icon, so the warning is noticed.
  function PulseDot({ color }: { color: string }) {
    const [pulse] = useState(() => new Animated.Value(1));
    useEffect(() => {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 1.12, duration: 900, useNativeDriver: USE_NATIVE_DRIVER }),
          Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: USE_NATIVE_DRIVER }),
        ]),
      );
      loop.start();
      return () => loop.stop();
    }, [pulse]);
    return (
      <Animated.View style={[styles.alertIcon, { backgroundColor: color, transform: [{ scale: pulse }] }]}>
        <Ionicons name="alert" size={26} color="#FFFFFF" />
      </Animated.View>
    );
  }

  const BRAND_GREEN = "#1F6F3F";
  const GLASS_CANVAS_LIGHT = '#F6F1E7';
  const GLASS_CANVAS_DARK = '#091411';

  function GlassCard({
    scheme,
    children,
    style,
  }: {
    scheme: 'light' | 'dark';
    children: React.ReactNode;
    style?: object;
    intensity?: number;
  }) {
    const gradId = useId();
    const border = scheme === 'dark' ? 'rgba(111, 208, 140, 0.22)' : 'rgba(167, 243, 208, 0.30)';
    const c1 = scheme === 'dark' ? 'rgba(30, 60, 50, 0.72)' : 'rgba(53, 109, 89, 0.88)';
    const c2 = scheme === 'dark' ? 'rgba(19, 40, 33, 0.76)' : 'rgba(35, 76, 62, 0.90)';
    const c3 = scheme === 'dark' ? 'rgba(12, 26, 21, 0.80)' : 'rgba(25, 57, 47, 0.92)';
    return (
      <View
        style={[
          glassStyles.card,
          { backgroundColor: 'transparent', borderColor: border },
          style,
        ]}>
        <Svg
          pointerEvents="none"
          viewBox="0 0 1 1"
          preserveAspectRatio="none"
          style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={c1} stopOpacity="1" />
              <Stop offset="0.52" stopColor={c2} stopOpacity="1" />
              <Stop offset="1" stopColor={c3} stopOpacity="1" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="1" height="1" fill={`url(#${gradId})`} />
        </Svg>
        <View pointerEvents="none" style={[glassStyles.sheen, { backgroundColor: scheme === 'dark' ? 'rgba(167, 243, 208, 0.14)' : 'rgba(255, 255, 255, 0.22)' }]} />
        {children}
      </View>
    );
  }

  function HeroGauge({
    score,
    zoneWord,
    zoneColor,
    scheme,
  }: {
    score: number | null;
    zoneWord: string;
    zoneColor: string;
    scheme: 'light' | 'dark';
  }) {
    // The dial fills the screen width less the card's side padding, so it follows the phone's size.
    const { width: screenWidth } = useWindowDimensions();
    const gaugeW = Math.min(Math.max(screenWidth - 24, 280), 520);
    const pct = score !== null ? Math.min(100, Math.max(0, score)) : 0;
    const cx = 166;
    const cy = 158;
    const r = 148;
    const polar = (deg: number, radius = r) => {
      const rad = (deg * Math.PI) / 180;
      return { x: cx + radius * Math.cos(rad), y: cy - radius * Math.sin(rad) * 0.8 };
    };
    const startPt = polar(180);
    const endPt = polar(0);
    const trackD = `M ${startPt.x} ${startPt.y} A ${r} ${r * 0.8} 0 0 1 ${endPt.x} ${endPt.y}`;
    const activeAngle = 180 - (pct / 100) * 180;
    const activePt = polar(activeAngle);
    const activeD = `M ${startPt.x} ${startPt.y} A ${r} ${r * 0.8} 0 0 1 ${activePt.x} ${activePt.y}`;
    const needleTip = polar(activeAngle, r - 24);
    const trackColor = scheme === 'dark' ? '#2A3532' : '#DDE4E0';
    const tickColor = scheme === 'dark' ? '#33433F' : '#C9DCD2';
    const inkColor = scheme === 'dark' ? '#F3F7F5' : '#191C24';
    const mutedColor = scheme === 'dark' ? '#93A8A0' : '#596170';
    const arcColor = score === null ? trackColor : zoneColor;
    const dialFont = Platform.select({
      ios: 'System',
      android: 'sans-serif',
      default: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    });
    const dialTicks = Array.from({ length: 21 }, (_, i) => {
      const deg = 180 - (i / 20) * 180;
      const major = i % 5 === 0;
      const outer = polar(deg, r - 10);
      const inner = polar(deg, r - (major ? 20 : 16));
      return { key: i, x1: outer.x, y1: outer.y, x2: inner.x, y2: inner.y, major };
    });

    return (
      <View style={designStyles.gaugeWrap}>
        <Svg width={gaugeW} height={(gaugeW * 162) / 352} viewBox="-10 10 352 162">
          <Defs>
            <LinearGradient id="heroGaugeGrad" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={arcColor} stopOpacity="0.16" />
              <Stop offset="0.55" stopColor={arcColor} stopOpacity="0.65" />
              <Stop offset="1" stopColor={arcColor} stopOpacity="1" />
            </LinearGradient>
          </Defs>
          {dialTicks.map((t) => (
            <Line
              key={t.key}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke={tickColor}
              strokeWidth={t.major ? 2 : 1.35}
              strokeLinecap="round"
            />
          ))}
          <Path d={trackD} stroke={trackColor} strokeWidth={1.75} strokeLinecap="round" fill="none" />
          {[0, 25, 50, 75, 100].map((value) => {
            const p = polar(180 - (value / 100) * 180, r + 14);
            return (
              <SvgText key={value} x={p.x} y={p.y + 4} textAnchor="middle" fontFamily={dialFont} fontSize="11" fontWeight="600" fill={mutedColor}>
                {value}
              </SvgText>
            );
          })}
          {score !== null && pct > 0 ? (
            <Path d={activeD} stroke="url(#heroGaugeGrad)" strokeWidth={3.5} strokeLinecap="round" fill="none" />
          ) : null}
          {score !== null ? (
            <>
              <Circle cx={activePt.x} cy={activePt.y} r={9} fill={arcColor} opacity={0.16} />
              <Circle cx={activePt.x} cy={activePt.y} r={5} fill={inkColor} stroke="#FFFFFF" strokeWidth={2} />
              <Line
                x1={cx}
                y1={cy}
                x2={needleTip.x}
                y2={needleTip.y}
                stroke={inkColor}
                strokeWidth={3}
                strokeLinecap="round"
              />
              <Circle cx={cx} cy={cy} r={6} fill={inkColor} />
            </>
          ) : null}
        </Svg>
      </View>
    );
  }

  // The three part cards. Each opens the step that adds its information (reports open the upload screen).
  const PART_CARDS: { key: 'lifestyle' | 'conditions' | 'reports'; label: string; icon: keyof typeof Ionicons.glyphMap; route: '/onboarding/step-3' | '/onboarding/step-2' | '/(app)/reports/upload' }[] = [
    { key: 'lifestyle', label: 'Lifestyle', icon: 'leaf-outline', route: '/onboarding/step-3' },
    { key: 'conditions', label: 'Conditions', icon: 'medkit-outline', route: '/onboarding/step-2' },
    { key: 'reports', label: 'Reports', icon: 'flask-outline', route: '/(app)/reports/upload' },
  ];

  function partStatus(score: number | null): string {
    if (score === null) return 'No data';
    if (score >= 70) return 'Normal';
    if (score >= 40) return 'Watch';
    return 'Critical';
  }

  function partStatusColor(score: number | null, _p: Palette): string {
    if (score === null) return '#CBD5E1';
    if (score >= 70) return '#86EFAC';
    if (score >= 40) return '#FDE047';
    return '#FCA5A5';
  }

  // Word and colour for each server level. Used by the hero when the server has sent a level.
  const LEVEL_ZONE: Record<IndicatorLevel, { word: string; color: string }> = {
    healthy: { word: 'Normal', color: '#2E9E5B' },
    recorded: { word: 'Recorded', color: '#2E9E5B' },
    watch: { word: 'Watch', color: '#E0A526' },
    critical: { word: 'Critical', color: '#D6334A' },
  };

  // The headline follows the same band as the dial's label (SCORE_ZONES), so the two never disagree.
  function heroZoneWord(score: number): string {
    return SCORE_ZONES.find((z) => score <= z.to)?.word ?? 'Critical';
  }

  // The conditions indicator overrides the headline, so a user with recorded or critical conditions never sees "Good Health".
  function conditionOverride(level: IndicatorLevel | null): { title: string; sub: string } | null {
    if (level === 'recorded') return { title: 'Conditions Recorded', sub: 'Some conditions on your record are not yet scored.' };
    if (level === 'watch') return { title: 'Keep Improving', sub: 'Some conditions on your record need attention.' };
    if (level === 'critical') return { title: 'Needs Attention', sub: 'Some conditions on your record need timely review.' };
    return null;
  }

  function heroTitle(score: number | null, level: IndicatorLevel | null): string {
    const override = conditionOverride(level);
    if (override) return override.title;
    if (score === null) return "Let's get started";
    const word = heroZoneWord(score);
    if (word === 'Normal') return 'Good Health!';
    if (word === 'Watch') return 'Keep Improving';
    return 'Needs Attention';
  }

  function heroSubtitle(score: number, level: IndicatorLevel | null): string {
    const override = conditionOverride(level);
    if (override) return override.sub;
    const word = heroZoneWord(score);
    if (word === 'Normal') return "Keep going, you're on the right track.";
    if (word === 'Watch') return 'A few steps will lift your score.';
    return 'Review your lifestyle and reports with your doctor.';
  }

  // Conditions on the record, grouped by the body area they relate to. For awareness only: not a diagnosis, not advice.
  const CATEGORY_LABEL: Record<string, string> = {
    cardiovascular: 'Heart and blood vessels',
    inflammatory: 'Immune and inflammation',
    renal: 'Kidneys',
    metabolic: 'Blood sugar and metabolism',
    thyroid: 'Thyroid',
    blood: 'Blood',
    congenital: 'Present from birth',
    congenital_or_genetic: 'Inherited or present from birth',
    endocrine_metabolic: 'Hormones and metabolism',
    eye: 'Eyes',
    family_history: 'Family history',
    gastroenterology: 'Digestive system',
    genetic: 'Inherited conditions',
    hematological: 'Blood',
    hepatology: 'Liver',
    mental_health: 'Mood and mental health',
    musculoskeletal: 'Bones and joints',
    neurological: 'Brain and nerves',
    neuromuscular: 'Muscles and nerves',
    oncology: 'Cancers',
    ophthalmology: 'Eyes',
    other: 'Other conditions',
    reproductive: 'Pregnancy and reproduction',
    respiratory: 'Lungs and breathing',
    sensory: 'Hearing and vision',
    not_grouped: 'Other conditions',
  };

  const LEVEL_LABEL: Record<string, string> = {
    healthy: 'Healthy',
    recorded: 'Recorded',
    watch: 'Watch',
    critical: 'Critical',
  };
  const LEVEL_COLOR_LIGHT: Record<string, string> = {
    healthy: '#286445',
    recorded: '#496555',
    watch: '#835111',
    critical: '#923C34',
  };
  const LEVEL_COLOR: Record<string, string> = {
    healthy: '#2E9E5B',
    recorded: '#94A3B8',
    watch: '#E8A33D',
    critical: '#E34255',
  };

  // Awareness card. Levels and groups come from the server. The card shows no amounts or counts.
  function ConditionGroupsCard({ scheme, awareness }: { scheme: 'light' | 'dark'; awareness: ConditionAwareness }) {
    const keys = Object.keys(awareness.groups);
    if (keys.length === 0) return null;
    const light = scheme === 'light';
    const ink = light ? '#191C24' : '#F5FAF7';
    const muted = light ? '#596170' : 'rgba(245, 250, 247, 0.72)';
    const levelFor = (key: string) => awareness.indicators?.categories.find((c) => c.category === key)?.level ?? 'recorded';
    return (
      <View style={[designStyles.metricsSection, { backgroundColor: light ? '#FBF8F1' : 'rgba(255, 255, 255, 0.08)', borderColor: light ? '#DDD3BF' : 'rgba(255, 255, 255, 0.14)', borderWidth: 1, borderRadius: 18, padding: 14, gap: 10 }]}>
        <Text style={[designStyles.glassSectionHeading, { color: ink, fontSize: 16 }]}>Conditions on your record</Text>
        <Text style={{ color: muted, fontSize: 12.5, lineHeight: 17 }}>Grouped by the body area they relate to. This is to keep you aware. It is not a diagnosis or advice.</Text>
        {keys.map((key) => (
          <View key={key} style={{ gap: 4 }}>
            <Text style={{ color: ink, fontSize: 13.5, fontWeight: '700' }}>{CATEGORY_LABEL[key] ?? key}: {LEVEL_LABEL[levelFor(key)] ?? levelFor(key)}</Text>
            {awareness.groups[key].map((item) => (
              <Text key={item.name} style={{ color: muted, fontSize: 13 }}>• {item.name}</Text>
            ))}
          </View>
        ))}
      </View>
    );
  }

  // Dashboard: header, the most urgent card first, then the health score, briefing and reports.
  // `greeting` is drawn at the left of the header. It is passed in from the route, so the name of the person is read in one place only (the app-shell widget).
  export function DashboardHome({ greeting, banner }: { greeting?: React.ReactNode; banner?: React.ReactNode }) {
    const router = useRouter();
    // A free account sees a lock on each Premium card, and tapping it opens the plan screen. While the plan is still loading nothing shows locked.
    const plan = useSubscription();
    const openPremium = (route: string) => router.push((plan.locked ? '/(app)/settings/subscription' : route) as never);
    // A tile needing a plan feature is locked until the plan loads and the feature is in it.
    const lockedFor = (feature: string) => plan.isSuccess && !plan.hasFeature(feature);
    const insets = useSafeAreaInsets();
    const offline = useIsOffline();
    const conditionAwareness = useConditionGroups();
    const overallLevel = conditionAwareness.data?.indicators?.overall ?? null;
    const home = useHome();
    useSyncBriefingLocation();
    const queryClient = useQueryClient();
    const profiles = useAccountProfiles();
    // Reloads the dashboard's data and the account's profiles, so the bottom dock and the family view match the account in use.
    const reloadAll = useCallback(
      () =>
        Promise.all([
          queryClient.invalidateQueries({ queryKey: queryKeys.home.root }),
          queryClient.invalidateQueries({ queryKey: queryKeys.score.root }),
          profiles.refetch(),
        ]),
      [queryClient, profiles.refetch],
    );
    const pullRefresh = usePullToRefresh(reloadAll);
    const [nativeRefreshing, setNativeRefreshing] = useState(false);
    const refreshFromPhone = useCallback(async () => {
      setNativeRefreshing(true);
      await reloadAll();
      setNativeRefreshing(false);
    }, [reloadAll]);
    // The first unfinished onboarding step, from the status endpoint. The profile card opens it.
    const nextStep = useProfileCompleteness().data?.next_step ?? null;
    const STEP_OF: Record<OnboardingStepKey, OnboardingStepNumber> = { basics: 1, history: 2, lifestyle: 3, reports: 4 };
    const unread = useUnreadCount().data ?? 0;
    // A family view shows the health details only: the Social row is not shown.
    const familyView = useIsFamilyView();
    const activeProfile = useActiveProfile();
    // A family member is named by the nickname the family gave, never by a Google name (real name never sits next to health data).
    const familyName = activeProfile?.nickname ?? 'Family member';
    useNotificationStream();
    const scheme = useResolvedScheme();
    const p = scheme === 'dark' ? DARK : LIGHT;
    const theme = usePalette();
    const [scoreInfoOpen, setScoreInfoOpen] = useState(false);
    // Coming back to Home always starts at the top.
    const scrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
    // Each time Home comes into view, the dials sweep in again from empty.
    const [runId, setRunId] = useState(0);
    // Each time Home comes into view the data is asked for again. The server works the score out from what is saved at that moment,
    // so a report added or deleted, or a step changed, since the last visit shows in the score right away. A request that is already
    // running (the first load) is left alone rather than restarted.
    useFocusEffect(
      useCallback(() => {
        scrollRef.current?.scrollTo({ y: 0, animated: false });
        setRunId((n) => n + 1);
        void queryClient.invalidateQueries({ queryKey: queryKeys.home.root }, { cancelRefetch: false });
        void queryClient.invalidateQueries({ queryKey: queryKeys.score.root }, { cancelRefetch: false });
        void profiles.refetch();
      }, [queryClient, profiles.refetch]),
    );

    if (home.isLoading) {
      return (
        <View style={[styles.container, { backgroundColor: p.bg, paddingTop: insets.top + 20, paddingHorizontal: 20, gap: 14 }]}>
          <Skeleton height={44} style={{ width: '60%' }} />
          <Skeleton height={96} />
          <Skeleton height={180} />
          <Skeleton height={110} />
        </View>
      );
    }

    // The home request failed: show the reason and a retry, not an empty dashboard.
    if (home.isError) {
      return (
        <View style={[styles.container, { backgroundColor: p.bg, paddingTop: insets.top + 20 }]}>
          <Card p={p}>
            <Text style={[styles.cardTitle, { color: p.text }]}>{offline ? "You are offline" : "We could not load your home"}</Text>
            <Text style={[styles.cardText, { color: p.muted }]}>
              {offline ? "Your score and reports will load when you are back online." : "Something went wrong on our side. Try again in a moment."}
            </Text>
            <Pressable
              accessibilityRole="button"
              disabled={home.isFetching}
              onPress={() => void home.refetch()}
              style={[styles.retry, home.isFetching && styles.retryBusy]}>
              <Text style={styles.retryText}>{home.isFetching ? "Trying again…" : "Try again"}</Text>
            </Pressable>
          </Card>
        </View>
      );
    }

    const data = home.data;
    // A score exists, but no lab report has added its part yet.
    const partialScore = !!data?.health_score && data?.health_score_parts?.reports == null;

    const canvasBg = scheme === 'dark' ? GLASS_CANVAS_DARK : GLASS_CANVAS_LIGHT;
    const heroBg = scheme === 'dark' ? '#161B1A' : '#FFFFFF';
    const heroBorder = scheme === 'dark' ? '#242D2A' : '#E2EBE5';
    const heroInk = scheme === 'dark' ? '#F3F7F5' : '#191C24';
    const heroMuted = scheme === 'dark' ? '#93A8A0' : '#596170';
    const heroBtnBg = scheme === 'dark' ? '#1F2725' : '#FFFFFF';
    const heroBtnBorder = scheme === 'dark' ? '#2D3835' : '#E2EBE5';

    return (
      <ScrollView
        ref={scrollRef}
        {...pullRefresh.listProps}
        {...pullRefresh.touch}
        refreshControl={Platform.OS === 'web' || offline ? undefined : <RefreshControl refreshing={nativeRefreshing} onRefresh={refreshFromPhone} />}
        style={{ flex: 1, backgroundColor: canvasBg }}
        contentContainerStyle={[
          styles.container,
          { backgroundColor: canvasBg, paddingBottom: Math.max(insets.bottom, 16) + 92 },
        ]}>
        <PullIndicator pull={pullRefresh.pull} busy={pullRefresh.busy} />
        {banner}

        {/* Top curved white/elevated hero card (Figma Mint redesign + glassmorphic reference) */}
        <View
          style={[
            designStyles.heroSurface,
            {
              backgroundColor: heroBg,
              borderColor: heroBorder,
              paddingTop: offline ? 12 : Math.max(insets.top, 20) + 8,
            },
          ]}>
          <View style={styles.header}>
            {greeting}
            <View style={styles.headerActions}>
              {familyView ? null : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Calendar"
                  onPress={() => router.push('/(app)/calendar')}
                  style={[styles.bellBtn, { backgroundColor: heroBtnBg, borderColor: heroBtnBorder }]}>
                  <Ionicons name="calendar-outline" size={19} color={heroInk} />
                </Pressable>
              )}
              {familyView ? null : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Notifications"
                  onPress={() => router.push('/(app)/notifications')}
                  style={[styles.bellBtn, { backgroundColor: heroBtnBg, borderColor: heroBtnBorder }]}>
                  <Ionicons name="notifications-outline" size={19} color={heroInk} />
                  {unread > 0 ? <View style={styles.unreadDot} /> : null}
                </Pressable>
              )}
            </View>
          </View>

          {data?.critical_banner ? (
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                data?.critical_report_id
                  ? router.push({ pathname: '/(app)/reports/interpretation/[id]', params: { id: data.critical_report_id } })
                  : router.push('/(app)/notifications')
              }
              style={[styles.alert, { backgroundColor: p.redSoft, borderColor: p.redBorder }]}>
              <PulseDot color={p.red} />
              <View style={styles.flex}>
                <Text style={[styles.alertTitle, { color: p.red }]}>Contact your doctor now!</Text>
                <Text style={[styles.alertText, { color: p.muted }]}>Critical findings in your report.</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={p.red} />
            </Pressable>
          ) : null}

          {!familyView && data && data.percent < 60 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push(nextStep ? stepHref(STEP_OF[nextStep]) : '/(app)/reports/upload')}
              style={[styles.profile, { backgroundColor: scheme === 'dark' ? '#1D2523' : '#F4F9F6', borderColor: heroBtnBorder }]}>
              <View style={styles.rowTop}>
                <Text style={[styles.cardTitle, styles.flex, { color: heroInk }]}>Complete your profile</Text>
                <Ionicons name="chevron-forward" size={20} color={scheme === 'dark' ? '#6FD08C' : BRAND_GREEN} />
              </View>
              <ProgressBar percent={data.percent} />
              <Text style={[styles.cardText, { color: heroMuted }]}>{data.percent}% complete</Text>
            </Pressable>
          ) : null}

          {familyView ? (
            <FamilyHealthSummary displayName={familyName} />
          ) : (
            <View style={designStyles.heroInner}>
              <View style={styles.heroTop}>
                <View style={designStyles.labelRow}>
                  <Text style={[designStyles.heroKicker, { color: heroMuted }]}>HEALTH SCORE</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel="How is the score calculated" onPress={() => setScoreInfoOpen(true)} hitSlop={8}>
                    <Ionicons name="information-circle-outline" size={15} color={heroMuted} />
                  </Pressable>
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel="Score history" onPress={() => router.push('/(app)/health-score')} hitSlop={8} style={styles.historyLink}>
                  <Text style={[Type.label, { color: scheme === 'dark' ? '#6FD08C' : '#226B4B' }]}>History</Text>
                  <Ionicons name="arrow-forward" size={14} color={scheme === 'dark' ? '#6FD08C' : '#226B4B'} />
                </Pressable>
              </View>
              <Text style={[designStyles.heroReportTitle, { color: heroInk }]}>Health Score Report</Text>
              {(() => {
                const heroScore = data?.health_score ? Number(data.health_score) : null;
                // The server's level for the total decides the word and colour, so the hero matches the score the server computed.
                const serverTotal = conditionAwareness.data?.partLevels?.total ?? null;
                const zone = serverTotal ? LEVEL_ZONE[serverTotal] : heroScore === null ? null : SCORE_ZONES.find((z) => heroScore <= z.to) ?? null;
                const zoneColor = zone?.color ?? '#226B4B';
                const override = conditionOverride(overallLevel);
                const zoneWord = override ? override.title : zone?.word ?? 'Not scored';
                return (
                  <>
                    <HeroGauge score={heroScore} zoneWord={zoneWord} zoneColor={zoneColor} scheme={scheme} />
                    {zone ? (
                      <Text style={[designStyles.heroSub, { color: zone.color, textAlign: 'center', fontWeight: '800', fontSize: 18, lineHeight: 24, marginTop: -6 }]}>
                        {zone.word === 'Normal' ? 'On track' : zone.word === 'Watch' ? 'Watch' : 'Attention'}
                      </Text>
                    ) : null}
                    <View style={designStyles.heroStatusBlock}>
                      <Text style={[designStyles.heroTitle, { color: heroInk }]}>{partialScore ? 'Partial score' : heroTitle(heroScore, overallLevel)}</Text>
                      <Text style={[designStyles.heroSub, { color: heroMuted }]}>
                        {partialScore
                          ? 'Based on your lifestyle and conditions only. Add a lab report to complete it.'
                          : heroScore !== null
                            ? heroSubtitle(heroScore, overallLevel)
                            : (data?.unlock_lines[0] ?? 'Add your details to see your score.')}
                      </Text>
                    </View>
                  </>
                );
              })()}
            </View>
          )}
        </View>

        {/* Atmospheric lower glassmorphic section */}
        <View style={designStyles.lowerBody}>
          <View pointerEvents="none" style={[glassStyles.orbTopRight, { backgroundColor: scheme === 'dark' ? 'rgba(111, 208, 140, 0.16)' : 'rgba(40, 100, 69, 0.09)' }]} />
          <View pointerEvents="none" style={[glassStyles.orbBottomLeft, { backgroundColor: scheme === 'dark' ? 'rgba(45, 212, 191, 0.10)' : 'rgba(34, 107, 75, 0.07)' }]} />

          {familyView ? null : (
            <View style={designStyles.overviewSection}>
              <Text style={[designStyles.glassSectionHeading, { color: scheme === 'dark' ? '#F5FAF7' : '#18392B' }]}>Health overview</Text>
              <View style={designStyles.overviewRow}>
                {PART_CARDS.map((part) => {
                  const score = data?.health_score_parts?.[part.key] ?? null;
                  // Every tile reads the server's level for its part, so the label matches the score the server computed.
                  const serverLevel = conditionAwareness.data?.partLevels?.[part.key] ?? null;
                  const statusLabel = serverLevel ? LEVEL_LABEL[serverLevel] : partStatus(score);
                  const statusColor = serverLevel
                    ? (scheme === 'light' ? LEVEL_COLOR_LIGHT[serverLevel] : LEVEL_COLOR[serverLevel])
                    : scheme === 'light'
                      ? (score === null ? '#496555' : score >= 70 ? '#286445' : score >= 40 ? '#835111' : '#923C34')
                      : partStatusColor(score, p);
                  const overviewInner = (
                    <>
                      <View style={designStyles.overviewTop}>
                        <View style={[designStyles.overviewIconPill, scheme === 'light' ? { backgroundColor: '#E2ECDF' } : null]}>
                          <Ionicons name={part.icon} size={15} color={scheme === 'light' ? '#286445' : '#E6F7EE'} />
                        </View>
                        <Ionicons name="chevron-forward" size={14} color={scheme === 'light' ? '#496555' : 'rgba(245, 250, 247, 0.72)'} />
                      </View>
                      <Text style={[designStyles.overviewLabel, scheme === 'light' ? { color: '#18392B' } : null]} numberOfLines={1}>
                        {part.label}
                      </Text>
                      <View style={designStyles.statusRow}>
                        <View style={[designStyles.dot, { backgroundColor: statusColor }]} />
                        <Text style={[Type.small, { color: statusColor }]} numberOfLines={1}>
                          {statusLabel}
                        </Text>
                      </View>
                    </>
                  );
                  return (
                    <Pressable
                      key={part.key}
                      accessibilityRole="button"
                      accessibilityLabel={`${part.label}: ${statusLabel}`}
                      onPress={() =>
                        router.push(part.route === '/(app)/reports/upload' ? part.route : { pathname: part.route, params: { edit: 'true' } })
                      }
                      style={designStyles.overviewCardPressable}>
                      {scheme === 'light' ? (
                        <View style={[designStyles.overviewCard, { backgroundColor: 'rgba(250, 253, 248, 0.62)', borderColor: 'rgba(40, 100, 69, 0.16)', borderWidth: 1 }]}>
                          {overviewInner}
                        </View>
                      ) : (
                        <GlassCard scheme={scheme} style={designStyles.overviewCard}>
                          {overviewInner}
                        </GlassCard>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}

          {familyView ? null : (
            <View style={styles.toolsList}>
              <MetricTiles p={p} scheme={scheme} offline={offline} familyView={familyView} lockedFor={lockedFor} />
            </View>
          )}

          {familyView ? null : <BiologicalAgeCard scheme={scheme} />}

          <DashboardFooter p={p} scheme={scheme} />
        </View>

        <BottomSheet visible={scoreInfoOpen} onClose={() => setScoreInfoOpen(false)} dragHandleOnly>
          <View style={infoSheetStyles.header}>
            <View style={[infoSheetStyles.badge, { backgroundColor: theme.accentSoft }]}>
              <Ionicons name="analytics-outline" size={20} color={theme.accent} />
            </View>
            <View style={infoSheetStyles.headerCopy}>
              <Text style={[infoSheetStyles.title, { color: theme.textStrong }]}>How it is calculated</Text>
              <Text style={[infoSheetStyles.subtitle, { color: theme.muted }]}>Three parts, one range</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={() => setScoreInfoOpen(false)}
              hitSlop={8}
              style={({ pressed }) => [
                infoSheetStyles.closeBtn,
                { backgroundColor: theme.surface, borderColor: theme.border, opacity: pressed ? 0.7 : 1 },
              ]}>
              <Ionicons name="close" size={18} color={theme.text} />
            </Pressable>
          </View>

          <ScrollView
            style={infoSheetStyles.scroll}
            contentContainerStyle={infoSheetStyles.scrollContent}
            nestedScrollEnabled
            showsVerticalScrollIndicator={false}>
            <View style={[infoSheetStyles.callout, { borderLeftColor: theme.accent }]}>
              <Text style={[infoSheetStyles.calloutText, { color: theme.text }]}>
                Your indicator is worked out from the information you have added, using the app&apos;s settings. A part counts once you have added its information. Until a lab report is added, the indicator is labelled Partial, because it covers only lifestyle and conditions.
              </Text>
            </View>

            <View style={[infoSheetStyles.groupCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              {[
                {
                  icon: 'leaf-outline' as const,
                  title: 'Lifestyle',
                  body: 'Smoking lowers this part the most, then no exercise, high stress and too little sleep. Mostly sitting, a lot of sleep and having stopped smoking lower it a little.',
                },
                {
                  icon: 'medkit-outline' as const,
                  title: 'Medical history',
                  body: 'Each condition you have lowers this part. Heart and kidney disease lower it the most, then diabetes and high blood pressure, then thyroid conditions. Family history and medications are saved, but they do not change the score yet.',
                },
                {
                  icon: 'flask-outline' as const,
                  title: 'Lab reports',
                  body: 'Each result counts by its indicator: Normal counts the most, then Watch, then High or Low, then Critical. Results are grouped (blood count, cardiovascular, metabolic, inflammatory, thyroid, kidney, and other), and each group is averaged. Results older than a year count half, and results older than two years are not counted.',
                },
              ].map((item, idx, arr) => (
                <View
                  key={item.title}
                  style={[
                    infoSheetStyles.partRow,
                    idx < arr.length - 1 && { borderBottomWidth: Rule, borderBottomColor: theme.border },
                  ]}>
                  <View style={infoSheetStyles.partHead}>
                    <View style={[infoSheetStyles.partIcon, { backgroundColor: theme.accentSoft }]}>
                      <Ionicons name={item.icon} size={15} color={theme.accent} />
                    </View>
                    <Text style={[infoSheetStyles.partTitle, { color: theme.textStrong }]}>{item.title}</Text>
                  </View>
                  <Text style={[infoSheetStyles.partBody, { color: theme.muted }]}>{item.body}</Text>
                </View>
              ))}
            </View>

            <View style={[infoSheetStyles.groupCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[infoSheetStyles.partTitle, { color: theme.textStrong }]}>Total indicator</Text>
              <Text style={[infoSheetStyles.partBody, { color: theme.muted }]}>
                The average of the parts you have, shown as one indicator:
              </Text>
              <View style={styles.legend}>
                {[...SCORE_ZONES].reverse().map((zone) => (
                  <View key={zone.word} style={infoSheetStyles.legendRow}>
                    <View style={[styles.legendDot, { backgroundColor: zone.color }]} />
                    <Text style={[infoSheetStyles.legendText, { color: theme.text }]}>
                      <Text style={{ color: zone.color, fontWeight: '700' }}>
                        {zone.word === 'Normal' ? 'On track' : zone.word === 'Watch' ? 'Watch' : 'Attention'}
                      </Text>
                      {zone.word === 'Normal' ? ' — steady' : zone.word === 'Watch' ? ' — some below range' : ' — well below range'}
                    </Text>
                  </View>
                ))}
              </View>
            </View>

            <Text style={[infoSheetStyles.note, { color: theme.muted }]}>
              Note: Reovita helps you understand your health information. It does not provide a medical assessment or replace advice from your doctor.
            </Text>
          </ScrollView>

        </BottomSheet>
      </ScrollView>
    );
  }


  // The four metric tiles on the home page, with the link to the full list.
// Tools opened from the Metrics and tools page carry ?return=/metrics, so they can send the person back there.
function withMetricsReturn(route: string) {
  return withReturn(route, '/metrics');
}

// Opens a route with ?return=<path>, so its back button goes to that path first. A route that already has a query gets & instead of a second ?.
function withReturn(route: string, returnTo: string) {
  const separator = route.includes('?') ? '&' : '?';
  return `${route}${separator}return=${encodeURIComponent(returnTo)}` as never;
}

function MetricTiles({ p: _p, scheme, offline, familyView, lockedFor }: { p: Palette; scheme: 'light' | 'dark'; offline: boolean; familyView: boolean; lockedFor: (feature: string) => boolean }) {
  const router = useRouter();
  // The tiles the person chose on the Metrics and tools screen, hidden when this view cannot show them.
  const quickIds = useQuickAccess();
  const quickItems = quickIds
    .map((id) => quickAccessItem(id))
    .filter((item): item is QuickAccessItem => !!item && !(familyView && !!item.hideWhenFamily) && !(offline && !!item.hideWhenOffline));
  const isLocked = (item: QuickAccessItem) => !!item.feature && lockedFor(item.feature);
  const openQuick = (item: QuickAccessItem) => (isLocked(item) ? router.push('/(app)/settings/subscription' as never) : router.push(withReturn(item.route, '/dashboard')));
  const row = (title: string, subtitle: string | null, icon: React.ComponentProps<typeof Ionicons>['name'], onPress: () => void, tall = false, locked = false) => {
    const light = scheme === 'light';
    const tileInner = (
      <>
        <View style={[designStyles.glassTileIcon, light ? { backgroundColor: '#E2ECDF' } : null]}>
          <Ionicons name={icon} size={18} color={light ? '#286445' : '#E6F7EE'} />
        </View>
        <View style={designStyles.flex}>
          <Text style={[designStyles.glassTileTitle, tall ? { fontSize: 15 } : null, light ? { color: '#18392B' } : null]} numberOfLines={1}>{title}</Text>
          {subtitle ? <Text style={[designStyles.glassTileSub, light ? { color: '#496555' } : null]} numberOfLines={1}>{subtitle}</Text> : null}
        </View>
        {locked ? <PremiumBadge /> : <Ionicons name="chevron-forward" size={16} color={light ? '#496555' : 'rgba(245, 250, 247, 0.72)'} />}
      </>
    );
    return (
      <Pressable key={title} accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={{ flex: 1 }}>
        {light ? (
          <View style={[designStyles.tile, { flex: 1, backgroundColor: 'rgba(250, 253, 248, 0.62)', borderColor: 'rgba(40, 100, 69, 0.16)', borderWidth: 1 }, tall ? { paddingVertical: 12, paddingHorizontal: 14 } : null]}>
            {tileInner}
          </View>
        ) : (
          <GlassCard scheme={scheme} style={[designStyles.tile, { flex: 1 }, tall ? { paddingVertical: 12, paddingHorizontal: 14 } : null]}>
            {tileInner}
          </GlassCard>
        )}
      </Pressable>
    );
  };
  return (
    <View style={designStyles.metricsSection}>
      <View style={styles.metricHead}>
        <Text style={[designStyles.glassSectionHeading, { color: scheme === 'dark' ? '#F5FAF7' : '#18392B' }]}>Metrics and tools</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Explore all metrics and tools" onPress={() => router.push('/(app)/metrics' as never)} hitSlop={10}>
          <View style={designStyles.exploreLink}>
            <Text style={[designStyles.exploreLinkText, { color: scheme === 'dark' ? '#F5FAF7' : '#286445' }]}>Explore all</Text>
            <Ionicons name="arrow-forward" size={13} color={scheme === 'dark' ? '#F5FAF7' : '#286445'} />
          </View>
        </Pressable>
      </View>
      {quickItems.length === 0 ? (
        <Text style={[Type.small, { color: scheme === 'dark' ? 'rgba(245, 250, 247, 0.72)' : '#496555' }]}>No tiles are showing. Tap Edit on Metrics and tools to choose up to 4.</Text>
      ) : (
        <>
          <View style={designStyles.bento}>
            {quickItems[0] ? (
              <Pressable accessibilityRole="button" accessibilityLabel={quickItems[0].title} onPress={() => openQuick(quickItems[0])} style={designStyles.bentoBigPressable}>
                <GlassCard scheme={scheme} style={designStyles.bentoBig}>
                  <View style={designStyles.bentoTop}>
                    <View style={designStyles.glassTileIcon}>
                      <Ionicons name={quickItems[0].icon} size={18} color="#E6F7EE" />
                    </View>
                    {isLocked(quickItems[0]) ? <PremiumBadge /> : (
                      <View style={designStyles.diagArrow}>
                        <Ionicons name="arrow-up-outline" size={16} color="rgba(245, 250, 247, 0.85)" />
                      </View>
                    )}
                  </View>
                  <Svg width={120} height={34} viewBox="0 0 120 34" style={{ marginVertical: 2 }}>
                    <Path
                      d="M 4 20 C 20 20 28 14 40 16 S 58 26 72 18 S 92 10 104 14 S 114 18 116 16"
                      stroke="rgba(230, 247, 238, 0.55)"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                    />
                  </Svg>
                  <View>
                    <Text style={designStyles.glassBigTitle} numberOfLines={1}>{quickItems[0].title}</Text>
                    <Text style={designStyles.glassTileSub} numberOfLines={1}>{quickItems[0].subtitle}</Text>
                  </View>
                </GlassCard>
              </Pressable>
            ) : null}
            {quickItems.length > 1 ? (
              <View style={designStyles.bentoSide}>
                {quickItems.slice(1, 3).map((item) => row(item.title, null, item.icon, () => openQuick(item), false, isLocked(item)))}
              </View>
            ) : null}
          </View>
          {quickItems[3] ? row(quickItems[3].title, quickItems[3].subtitle, quickItems[3].icon, () => openQuick(quickItems[3]), true, isLocked(quickItems[3])) : null}
        </>
      )}
    </View>
  );
}

  // Every metric and tool as rows, in two groups. Used by the full screen.
  function ToolRowsGroups({ p, scheme, offline, familyView, lockedFor, openPremium, reportsCount }: { p: Palette; scheme: 'light' | 'dark'; offline: boolean; familyView: boolean; lockedFor: (feature: string) => boolean; openPremium: (route: string, feature: string) => void; reportsCount: number }) {
    const router = useRouter();
  const socialMe = useMyHandle();
  const socialUnread = useSocialUnread(socialMe.joined).data;
  const socialNew = (socialUnread?.unread ?? 0) + (socialUnread?.requests ?? 0);
    return (
      <StackIn>
      <>
              <View style={styles.groupFlat}>
              <BmiToolCard p={p} scheme={scheme} />
              <ToolCard
                p={p}
                icon="pulse-outline"
                mciIcon="heart-pulse"
                iconBg={scheme === 'dark' ? '#351219' : '#FEE2E2'}
                iconColor={scheme === 'dark' ? '#FB7185' : '#E11D48'}
                title="Vitals"
                subtitle="Blood pressure and weight"
                onPress={() => router.push(withMetricsReturn('/(app)/measurements'))}
              />
              <ToolCard
                p={p}
                icon="reader-outline"
                iconBg={scheme === 'dark' ? '#14213D' : '#E0E7FF'}
                iconColor={scheme === 'dark' ? '#818CF8' : '#4F46E5'}
                title="Health log"
                subtitle="Visits, medicines and reports"
                onPress={() => router.push(withMetricsReturn('/(app)/medical-history'))}
              />
              {familyView || offline ? null : (
                <ToolCard
                  p={p}
                  icon="barbell-outline"
                  iconBg={scheme === 'dark' ? '#0F2A1C' : '#E6F5EC'}
                  iconColor={scheme === 'dark' ? '#6FD08C' : BRAND_GREEN}
                  title="Fit me"
                  subtitle="Workouts and training plans"
                  right={lockedFor('fit_me') ? <PremiumBadge /> : null}
                  onPress={() => openPremium('/(app)/fit-me', 'fit_me')}
                />
              )}
              {offline ? null : (
                <ToolCard
                  p={p}
                  icon="medkit-outline"
                  iconBg={scheme === 'dark' ? '#2A200B' : '#FEF3C7'}
                  iconColor={scheme === 'dark' ? '#FBBF24' : '#D97706'}
                  title="Medication check"
                  subtitle="Check your medicines for interactions"
                  onPress={() => router.push(withMetricsReturn('/(app)/medication-interactions'))}
                />
              )}

              {offline ? (
                <Text style={[styles.cardText, { color: p.muted }]}>Move, scans and recent reports need a connection. They return when you are online.</Text>
              ) : null}
            {familyView || offline ? null : (
              <ToolCard
                p={p}
                icon="people-outline"
                iconBg={scheme === 'dark' ? '#27153D' : '#F3E8FF'}
                iconColor={scheme === 'dark' ? '#C084FC' : '#9333EA'}
                title="Social"
                subtitle="Share and cheer others on"
                right={
                  socialNew > 0 ? (
                    <View accessibilityLabel={`${socialNew} new`} style={[styles.toolCountPill, { backgroundColor: p.red }]}>
                      <Text style={[styles.toolCountText, { color: '#FFFFFF' }]}>{countLabel(socialNew)}</Text>
                    </View>
                  ) : null
                }
                onPress={() => router.push(SOCIAL_HOME)}
              />
            )}
              {familyView || offline ? null : (
                <ToolCard p={p} icon="walk-outline" iconBg={scheme === 'dark' ? '#0F2A1C' : '#E6F5EC'} iconColor={scheme === 'dark' ? '#6FD08C' : BRAND_GREEN}
                  title="Move" subtitle="Your steps and daily habits" onPress={() => router.push(withMetricsReturn('/(app)/move'))} />
              )}
            {familyView || offline ? null : (
              <ToolCard p={p} icon="flame-outline" iconBg={scheme === 'dark' ? '#0F2A1C' : '#E6F5EC'} iconColor={scheme === 'dark' ? '#6FD08C' : BRAND_GREEN}
                title="Calorie tracker" subtitle="Plan, log and track calories" onPress={() => openPremium('/(app)/calorie-tracker', 'meal_scan')} />
            )}
              {offline ? null : <ToolCard
                p={p}
                icon="document-text-outline"
                iconBg={scheme === 'dark' ? '#0B2E28' : '#CCFBF1'}
                iconColor={scheme === 'dark' ? '#2DD4BF' : '#0D9488'}
                title="Recent reports"
                subtitle="Your uploaded reports"
                right={
                  reportsCount > 0 ? (
                    <View style={[styles.toolCountPill, { backgroundColor: scheme === 'dark' ? '#1F1D33' : '#F1F5F9' }]}>
                      <Text style={[styles.toolCountText, { color: scheme === 'dark' ? '#A9A3C8' : '#475569' }]}>{countLabel(reportsCount)}</Text>
                    </View>
                  ) : null
                }
                onPress={() => router.push(withMetricsReturn('/(app)/reports/list'))}
              />}
              {offline ? null : <ToolCard
                p={p}
                icon="nutrition-outline"
                iconBg={scheme === 'dark' ? '#0F2C1F' : '#DCFCE7'}
                iconColor={scheme === 'dark' ? '#34D399' : '#16A34A'}
                title="Scan my fridge"
                subtitle="Simple meals to cook"
                onPress={() => openPremium('/(app)/fridge-scan', 'fridge_scan')}
              />}
              {offline ? null : <ToolCard
                p={p}
                icon="earth-outline"
                iconBg={scheme === 'dark' ? '#0B2538' : '#E0F2FE'}
                iconColor={scheme === 'dark' ? '#38BDF8' : '#0284C7'}
                title="Environmental briefing"
                subtitle="Air quality and weather for today"
                right={lockedFor('environmental_briefing') ? <PremiumBadge /> : null}
                onPress={() => openPremium('/(app)/briefings', 'environmental_briefing')}
              />}

        </View>
      </>
      </StackIn>
    );
  }

  // The full list of metrics and tools, opened from "Explore all".
  export function MetricsToolsScreen() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const scheme = useResolvedScheme();
    const p = scheme === 'dark' ? DARK : LIGHT;
    const theme = usePalette();
    const offline = useIsOffline();
    const familyView = useIsFamilyView();
    const plan = useSubscription();
    const home = useHome();
    // A card opens its screen when the plan has the feature; otherwise it opens the plan list. Until the plan loads nothing is locked.
    const lockedFor = (feature: string) => plan.isSuccess && !plan.hasFeature(feature);
    const openPremium = (route: string, feature: string) => (lockedFor(feature) ? router.push('/(app)/settings/subscription' as never) : router.push(withMetricsReturn(route)));
    // Edit lives in the URL (?edit=true) so it survives reloads and can be shared.
    const params = useLocalSearchParams<{ edit?: string }>();
    const editing = params.edit === 'true';
    // True while a tile is being dragged, so the page does not scroll with it.
    const [reordering, setReordering] = useState(false);
    const quickSelected = useQuickAccess();
    const quickReady = quickSelected.length === QUICK_ACCESS_LIMIT;
    // The quick access list as it was when editing began. Done stays disabled until the list differs from it.
    const [editStart, setEditStart] = useState<string | null>(() => (editing ? JSON.stringify(quickSelected) : null));
    const quickChanged = editStart !== null && JSON.stringify(quickSelected) !== editStart;
    // Each time the screen opens, the list starts at the top.
    const listRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
    useFocusEffect(
      useCallback(() => {
        listRef.current?.scrollTo({ y: 0, animated: false });
      }, []),
    );
    return (
      <View style={{ flex: 1, backgroundColor: p.bg }}>
        {/* The header stays fixed at the top; only the list below scrolls. */}
        <View style={[styles.screenHead, { paddingTop: Math.max(insets.top, 20) + 8, paddingHorizontal: 22, paddingBottom: 12, marginBottom: 0 }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => (editing ? router.replace('/(app)/metrics' as never) : goBackOr(router, '/(app)/(tabs)/dashboard' as never))} hitSlop={8} style={[styles.screenBack, { width: 40, height: 40, borderRadius: 12, backgroundColor: scheme === 'dark' ? '#0F2A1C' : '#E6F5EC', alignItems: 'center', justifyContent: 'center' }]}>
            <Ionicons name="chevron-back" size={22} color={scheme === 'dark' ? '#6FD08C' : BRAND_GREEN} />
          </Pressable>
          <Text style={[styles.screenTitle, { color: p.text }]}>Metrics and tools</Text>
          <View style={styles.flexSpacer} />
          <Pressable accessibilityRole="button" accessibilityLabel={editing ? 'Done editing quick access' : 'Edit quick access'} onPress={() => {
            if (editing) {
              router.replace('/(app)/metrics' as never);
              return;
            }
            setEditStart(JSON.stringify(quickSelected));
            router.setParams({ edit: 'true' });
          }} hitSlop={10} disabled={editing && (!quickReady || !quickChanged)} accessibilityState={{ disabled: editing && !quickReady }} style={[styles.editButton, editing && !quickReady && { opacity: 0.4 }]}>
            <Text style={[styles.editText, { color: scheme === 'dark' ? '#6FD08C' : BRAND_GREEN }]}>{editing ? 'Done' : 'Edit'}</Text>
          </Pressable>
        </View>
        <ScrollView
          ref={listRef}
          style={{ flex: 1 }}
          scrollEnabled={!reordering}
          contentContainerStyle={{ backgroundColor: p.bg, paddingHorizontal: 22, gap: 0, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 20) + 40, flexGrow: 1 }}>
          {editing ? <QuickAccessPicker familyView={familyView} offline={offline} onReorderChange={setReordering} onReset={() => router.replace('/(app)/metrics' as never)} /> : <ToolRowsGroups p={p} scheme={scheme} offline={offline} familyView={familyView} lockedFor={lockedFor} openPremium={openPremium} reportsCount={home.data?.reports_count ?? 0} />}
        </ScrollView>
      </View>
    );
  }


  const styles = StyleSheet.create({
  heroGauge: { alignItems: 'center', gap: 6 },
  scorePill: { paddingHorizontal: 14, paddingVertical: 4, borderRadius: 999 },
    // Even vertical rhythm; horizontal padding lives inside heroSurface and lowerBody so the curved hero spans edge-to-edge.
    container: { paddingHorizontal: 0, gap: 0, flexGrow: 1 },
    block: { gap: 2, marginBottom: -Gap.inner },
    list: { borderTopWidth: Rule },
    listRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16, borderBottomWidth: Rule },
    listIcon: { width: 28, alignItems: 'center' },
    historyLink: { flexDirection: 'row', alignItems: 'center', gap: 2 },
    flex: { flex: 1 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 0 },
    headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    bellBtn: {
      width: 44,
      height: 44,
      borderRadius: 22,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rowBadge: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', marginRight: 6 },
    rowBadgeText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
    unreadDot: {
      position: 'absolute',
      top: 6,
      right: 6,
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: '#1F6F3F',
    },
    alert: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      padding: 16,
      borderRadius: 20,
      borderWidth: 1,
    },
    alertIcon: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
    alertTitle: { fontSize: 16, fontWeight: '700' },
    alertText: { fontSize: 13, marginTop: 2 },
    profile: { padding: 16, borderRadius: 20, borderWidth: 1, gap: 8 },
    partsRow: { flexDirection: 'row', justifyContent: 'space-around', marginTop: 4 },
    hero: { borderRadius: 5, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 15, gap: 10, overflow: 'hidden' },
    // Light mode lifts the hero with a shadow; dark mode uses the border and the card colour instead.
    heroLift: { shadowColor: '#000', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.06, shadowRadius: 16, elevation: 3 },
    heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    heroPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
    heroPillText: { fontSize: 13, fontWeight: '700' },
    heroActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    historyPill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 16, borderWidth: 1 },
    historyPillText: { fontSize: 12.5, fontWeight: '700' },
    heroBody: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    heroText: { flex: 1, gap: 8 },
    heroTitle: { ...Type.title, fontSize: 24, lineHeight: 30 },
    heroSub: { ...Type.small },
    viewBtn: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, paddingHorizontal: 14, height: 36, borderRadius: 18, borderWidth: 1.5 },
    viewBtnText: { fontSize: 13, fontWeight: '700' },
    partsGrid: { flexDirection: 'row', borderTopWidth: Rule, borderBottomWidth: Rule, paddingVertical: 14 },
    partCard: { flex: 1, alignItems: 'center', gap: 6 },
    // Status text and arrow on one centred line.
    partFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, width: '100%' },
    partStatus: { ...Type.label, flexShrink: 1 },
    infoBackdrop: { flex: 1, backgroundColor: 'rgba(15, 12, 24, 0.45)', justifyContent: 'flex-end', ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' } as object) : {}), },
    infoSheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 32, gap: 8, flexShrink: 1 },
    infoBody: { gap: 8, paddingBottom: 4, paddingRight: 36 },
    legend: { gap: 6, marginTop: 2 },
    legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    legendDot: { width: 10, height: 10, borderRadius: 5 },
    infoHead: { fontSize: 14, fontWeight: '700', marginTop: 6 },
    infoClose: { marginTop: 12, height: 46, borderRadius: 16, backgroundColor: '#1F6F3F', alignItems: 'center', justifyContent: 'center' },
    infoCloseText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
    partGaugeCell: { alignItems: 'center', gap: 8 },
    partGaugeLabel: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    partRingLabel: { ...Type.label },
    recentRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1 },
    recentLabel: { fontSize: 14, fontWeight: '600' },
    card: { padding: 18, borderRadius: 22, borderWidth: 1, gap: 12 },
    cardTitle: { fontSize: 17, fontWeight: '700' },
    cardText: { fontSize: 14, lineHeight: 20, marginTop: 4 },
    iconBox: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    scoreTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    scoreBody: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    scoreValue: { fontSize: 44, fontWeight: '800', letterSpacing: 2, fontVariant: ['tabular-nums'] },
    // Rotating the whole SVG (not a group inside it) starts the arc at the top. Works on web too.
    rowTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    premiumHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
    premiumTitle: { fontSize: 15, fontWeight: '800' },
    premiumHint: { fontSize: 12.5 },
    retry: { alignSelf: 'flex-start', marginTop: 8, paddingHorizontal: 18, height: 40, borderRadius: 20, backgroundColor: '#1F6F3F', justifyContent: 'center' },
    retryBusy: { opacity: 0.6 },
    heroCta: { alignSelf: "flex-start", paddingHorizontal: 18, height: 44, borderRadius: 16, backgroundColor: "#1F6F3F", justifyContent: "center", shadowColor: "#1F6F3F", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.25, shadowRadius: 14, elevation: 4 },
    heroCtaText: { fontSize: 14, fontWeight: "700", color: "#FFFFFF" },
    retryText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
    sectionTitle: { fontSize: 20, fontWeight: '700', letterSpacing: -0.4, marginTop: 14, marginBottom: 6 },
    toolsList: { gap: 0 },
    metricHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    exploreLink: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 2, paddingVertical: 2 },
    exploreText: { fontSize: 12, fontWeight: '600' },
    metricWrap: { gap: 12 },
    metricGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
    metricTile: { width: '48%', minHeight: 124, borderRadius: 20, borderWidth: 1, padding: 14, justifyContent: 'space-between', gap: 12, shadowColor: '#14121C', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 12, elevation: 3 },
    metricTileFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
    screenHead: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 8 },
    screenBack: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -10 },
    screenTitle: { fontSize: 22, fontWeight: '700', letterSpacing: -0.4 },
    editButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
    editText: { fontSize: 15, fontWeight: '600' },
    flexSpacer: { flex: 1 },
    screenSub: { fontSize: 14, lineHeight: 20, marginBottom: 12 },
    groupFlat: { marginTop: 4 },
    groupLabel: { fontSize: 13, fontWeight: '600', marginTop: 14, marginBottom: 2 },
    toolCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      minHeight: 64,
      paddingVertical: 14,
      paddingHorizontal: 14,
      marginBottom: 10,
      borderRadius: 18,
      borderWidth: 1,
    },
    toolIconTile: {
      width: 40,
      height: 40,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    toolContent: {
      flex: 1,
      gap: 2,
    },
    toolTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    toolTitle: {
      fontSize: 16,
      fontWeight: '600',
      letterSpacing: -0.2,
    },
    toolSubtitle: {
      fontSize: 13.5,
      lineHeight: 19,
    },
    toolRightRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    toolBadge: {
      paddingHorizontal: 8,
      paddingVertical: 2.5,
      borderRadius: 8,
    },
    toolBadgeText: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.5,
    },
    toolBigValue: {
      fontSize: 22,
      fontWeight: '800',
      letterSpacing: -0.5,
      marginRight: 2,
    },
    toolLogBtn: {
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: 12,
      marginRight: 2,
    },
    toolLogBtnText: {
      fontSize: 13,
      fontWeight: '700',
    },
    toolIconBtn: {
      width: 36,
      height: 36,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 2,
    },
    toolCountPill: {
      minWidth: 28,
      height: 24,
      borderRadius: 12,
      paddingHorizontal: 8,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 2,
    },
    toolCountText: {
      fontSize: 13,
      fontWeight: '700',
    },
    avatarGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      marginRight: 2,
    },
    avatarDot: {
      width: 26,
      height: 26,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2,
    },
    avatarText: {
      fontSize: 11,
      fontWeight: '800',
    },
  });

// Ink for the white cards in light mode; dark mode keeps the glass text colours.
const infoSheetStyles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  badge: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  headerCopy: { flex: 1, gap: 2 },
  title: { fontSize: 17, fontWeight: '700', letterSpacing: -0.2 },
  subtitle: { fontSize: 12.5 },
  closeBtn: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { maxHeight: 400 },
  scrollContent: { gap: 14, paddingBottom: 8 },
  callout: { borderLeftWidth: 3, paddingLeft: 12, paddingVertical: 2 },
  calloutText: { fontSize: 13.5, lineHeight: 20 },
  groupCard: { borderRadius: 16, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12, gap: 8 },
  partRow: { paddingVertical: 10, gap: 6 },
  partHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  partIcon: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  partTitle: { fontSize: 14.5, fontWeight: '700' },
  partBody: { fontSize: 13, lineHeight: 19 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 2 },
  legendText: { fontSize: 13.5, lineHeight: 19 },
  note: { fontSize: 12, lineHeight: 17 },
  doneBtn: { minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 14 },
  doneBtnText: { fontSize: 15, fontWeight: '700' },
});

const glassStyles = StyleSheet.create({
  card: {
    overflow: 'hidden',
    borderWidth: 1,
    borderRadius: 18,
  },
  sheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1,
  },
  orbTopRight: {
    position: 'absolute',
    top: -30,
    right: -40,
    width: 190,
    height: 190,
    borderRadius: 95,
  },
  orbBottomLeft: {
    position: 'absolute',
    bottom: 60,
    left: -50,
    width: 210,
    height: 210,
    borderRadius: 105,
  },
});

const designStyles = StyleSheet.create({
  flex: { flex: 1 },
  heroSurface: {
    paddingHorizontal: 22,
    paddingBottom: 22,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    borderBottomWidth: 1,
    gap: 14,
  },
  heroInner: { gap: 4 },
  heroReportTitle: { fontSize: 26, lineHeight: 32, fontWeight: '700', letterSpacing: -0.6 },
  gaugeWrap: { alignItems: 'center', justifyContent: 'center', paddingTop: 6 },
  heroStatusBlock: { alignItems: 'center', gap: 4, marginTop: -4 },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20, marginTop: 2 },
  lowerBody: { paddingHorizontal: 22, paddingTop: 20, gap: 22, position: 'relative', overflow: 'hidden' },
  glassSectionHeading: { fontSize: 18, lineHeight: 24, fontWeight: '700', letterSpacing: -0.3, color: '#F5FAF7' },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  cardRule: { height: 1, width: '100%' },
  heroKicker: { fontSize: 10, fontWeight: '600', letterSpacing: 1 },
  heroLeft: { gap: 7 },
  heroTitle: { fontSize: 26, lineHeight: 32, fontWeight: '700', letterSpacing: -0.6, textAlign: 'center' },
  heroSub: { fontSize: 13, lineHeight: 18, textAlign: 'center' },
  rangeWrap: { marginTop: 2, gap: 2 },
  pointerTrack: { height: 14, position: 'relative' },
  pointerAnchor: { position: 'absolute', top: 0, marginLeft: -6.5 },
  segmentRow: { flexDirection: 'row', gap: 6 },
  segmentBar: { flex: 1, height: 8, borderRadius: 4 },
  rangeFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 30 },
  overviewSection: { gap: 10 },
  metricsSection: { gap: 10 },
  sectionHeading: { fontSize: 22, lineHeight: 27, fontWeight: '700', letterSpacing: -0.4 },
  overviewRow: { flexDirection: 'row', gap: 8 },
  overviewCardPressable: { flex: 1 },
  overviewCard: { borderRadius: 15, paddingHorizontal: 10, paddingVertical: 10, gap: 4 },
  overviewIconPill: { width: 26, height: 26, borderRadius: 9, backgroundColor: 'rgba(255, 255, 255, 0.16)', alignItems: 'center', justifyContent: 'center' },
  overviewTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  overviewLabel: { fontSize: 12.5, fontWeight: '600', color: '#F5FAF7', marginTop: 2 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  bento: { flexDirection: 'row', gap: 8 },
  quickList: { gap: 8 },
  bentoBigPressable: { flex: 1 },
  bentoBig: { flex: 1, borderRadius: 20, padding: 13, justifyContent: 'space-between', minHeight: 128 },
  bentoTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  diagArrow: { transform: [{ rotate: '45deg' }] },
  bentoSide: { width: 164, gap: 8 },
  glassBigTitle: { fontSize: 17, fontWeight: '700', color: '#F5FAF7' },
  exploreGlassPill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20 },
  exploreLink: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 2 },
  exploreLinkText: { fontSize: 12, fontWeight: '600', color: '#F5FAF7', textDecorationLine: 'underline' },
  tile: { flexDirection: 'row', alignItems: 'center', gap: 9, borderRadius: 16, paddingHorizontal: 11, paddingVertical: 10 },
  glassTileIcon: { width: 32, height: 32, borderRadius: 11, backgroundColor: 'rgba(255, 255, 255, 0.16)', alignItems: 'center', justifyContent: 'center' },
  glassTileTitle: { fontSize: 13.5, fontWeight: '600', color: '#F5FAF7' },
  glassTileSub: { fontSize: 11.5, color: 'rgba(229, 244, 235, 0.78)', marginTop: 1 },
  bigTitle: { fontSize: 18, fontWeight: '600' },
  tileIcon: { width: 30, height: 30, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tileTitle: { fontSize: 13, fontWeight: '600' },
});

// The CSS monospace stack (ui-monospace, Menlo, Consolas, ...) as the platform's own monospace font: React Native takes one family name.

// Ink footer from the Reovita website: the wordmark, three link columns and the legal lines. The colours are the site's, fixed in both themes.
function DashboardFooter({ p: _p, scheme }: { p: Palette; scheme: 'light' | 'dark' }) {
  const light = scheme === 'light';
  const markRgb = light ? '#18392B' : '#FFFFFF';
  const borderTopColor = light ? '#C9DBC8' : 'rgba(255, 255, 255, 0.16)';
  const legalColor = light ? '#496555' : 'rgba(245, 250, 247, 0.65)';
  const { width: windowWidth } = useWindowDimensions();
  const [wrapWidth, setWrapWidth] = useState(Math.max(240, windowWidth - 44));
  const activeWidth = wrapWidth > 0 ? wrapWidth : Math.max(240, windowWidth - 44);
  const svgHeight = Math.max(44, Math.round(activeWidth * (70 / 400)));
  const markFont = Platform.select({
    ios: 'System',
    android: 'sans-serif',
    default: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  });

  return (
    <View style={[footerStyles.footer, { borderTopColor }]}>
      <Text style={[footerStyles.legal, { color: legalColor }]}>© {new Date().getFullYear()} Reovita. All rights reserved.</Text>
      <Text style={[footerStyles.legal, { color: legalColor }]}>
        Reovita helps you understand your health information. It does not provide a medical assessment or replace advice from your doctor.
      </Text>
      <View
        style={[footerStyles.markWrap, { height: svgHeight }]}
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width;
          if (w > 0 && Math.abs(w - wrapWidth) > 1) setWrapWidth(w);
        }}>
        <Svg width={activeWidth} height={svgHeight} viewBox="0 0 400 70">
          <Defs>
            <LinearGradient id="reovitaFade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={markRgb} stopOpacity={scheme === 'dark' ? '0.16' : '0.20'} />
              <Stop offset="0.55" stopColor={markRgb} stopOpacity={scheme === 'dark' ? '0.08' : '0.10'} />
              <Stop offset="1" stopColor={markRgb} stopOpacity="0" />
            </LinearGradient>
          </Defs>
          <SvgText
            x="200"
            y="74"
            textAnchor="middle"
            fontFamily={markFont}
            fontSize="94"
            fontWeight="800"
            letterSpacing="-3"
            fill="url(#reovitaFade)">
            Reovita
          </SvgText>
        </Svg>
      </View>
    </View>
  );
}

const footerStyles = StyleSheet.create({
  footer: {
    marginTop: 0,
    paddingTop: 22,
    paddingBottom: 0,
    borderTopWidth: 1,
    gap: 12,
  },
  legal: {
    fontSize: 12,
    lineHeight: 18,
  },
  markWrap: {
    marginTop: 8,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
});

// Styles for the biological age card, matching Figma 108:2.
type BioFactorGroup = {
  factor: string;
  items: readonly { detail: string; years: string }[];
};

const BIO_ADD_GROUPS: readonly BioFactorGroup[] = [
  {
    factor: 'Weight',
    items: [
      { detail: 'Under 18.5 BMI', years: '+0.5' },
      { detail: '25 to 29.9 BMI', years: '+0.75' },
      { detail: '30 or more BMI', years: '+1.5' },
    ],
  },
  {
    factor: 'Sleep',
    items: [
      { detail: 'Outside 6 to 9 hours', years: '+0.75' },
      { detail: 'Slightly outside 7 to 8 hours', years: '+0.25' },
    ],
  },
  {
    factor: 'Stress',
    items: [
      { detail: 'Level 4', years: '+0.5' },
      { detail: 'Level 5', years: '+1' },
    ],
  },
  {
    factor: 'Smoking',
    items: [
      { detail: 'Current smoker', years: '+2' },
      { detail: 'Former smoker', years: '+0.5' },
    ],
  },
  { factor: 'Alcohol', items: [{ detail: 'Regular alcohol', years: '+0.75' }] },
  {
    factor: 'Exercise',
    items: [
      { detail: 'No exercise', years: '+1' },
      { detail: '1 to 2 times a week', years: '+0.25' },
    ],
  },
  { factor: 'Activity', items: [{ detail: 'Mostly sedentary day', years: '+0.5' }] },
];

const BIO_SUB_GROUPS: readonly BioFactorGroup[] = [
  { factor: 'Stress', items: [{ detail: 'Level 1 or 2', years: '-0.25' }] },
  {
    factor: 'Exercise',
    items: [
      { detail: '3 to 4 times a week', years: '-0.25' },
      { detail: '5 or more times a week', years: '-0.75' },
    ],
  },
  {
    factor: 'Activity',
    items: [
      { detail: 'Moderately active day', years: '-0.25' },
      { detail: 'Very active day', years: '-0.5' },
    ],
  },
  { factor: 'Baseline', items: [{ detail: 'Stress 3, normal weight, no smoking or regular alcohol', years: '0' }] },
];

function BioFactorTable({
  title,
  groups,
  theme,
  scheme,
}: {
  title: string;
  groups: readonly BioFactorGroup[];
  theme: ReturnType<typeof usePalette>;
  scheme: 'light' | 'dark';
}) {
  const addColor = scheme === 'light' ? '#923C34' : '#FCA5A5';
  const subColor = scheme === 'light' ? '#286445' : '#6FD08C';
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: theme.textStrong, fontSize: 14, fontWeight: '700' }}>{title}</Text>
      <View style={[bioTableStyles.table, { borderColor: theme.border, backgroundColor: theme.glassCard }]}>
        <View style={[bioTableStyles.headerRow, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
          <Text style={[bioTableStyles.headerCell, bioTableStyles.colFactor, { color: theme.muted }]}>Factor</Text>
          <Text style={[bioTableStyles.headerCell, bioTableStyles.colDetail, { color: theme.muted }]}>Condition</Text>
          <Text style={[bioTableStyles.headerCell, bioTableStyles.colYears, { color: theme.muted }]}>Years</Text>
        </View>
        {groups.map((group, gIdx) => {
          const isLastGroup = gIdx === groups.length - 1;
          return (
            <View
              key={group.factor}
              style={[
                bioTableStyles.groupRow,
                !isLastGroup && { borderBottomWidth: 1, borderBottomColor: theme.border },
              ]}>
              <Text style={[bioTableStyles.cellFactor, bioTableStyles.colFactor, { color: theme.textStrong }]}>{group.factor}</Text>
              <View style={bioTableStyles.groupItems}>
                {group.items.map((item, iIdx) => {
                  const isLastItem = iIdx === group.items.length - 1;
                  const yearColor = item.years.startsWith('+') ? addColor : item.years.startsWith('-') ? subColor : theme.muted;
                  return (
                    <View
                      key={item.detail}
                      style={[
                        bioTableStyles.subRow,
                        !isLastItem && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border },
                      ]}>
                      <Text style={[bioTableStyles.cellDetail, bioTableStyles.colDetail, { color: theme.muted }]}>{item.detail}</Text>
                      <Text style={[bioTableStyles.cellYears, bioTableStyles.colYears, { color: yearColor }]}>{item.years}</Text>
                    </View>
                  );
                })}
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

// How the biological age is worked out, shown in the bottom drawer from the info button.
function BioInfoContent({ onClose }: { onClose: () => void }) {
  const theme = usePalette();
  const scheme = useResolvedScheme();
  const body = { color: theme.muted, fontSize: 13.5, lineHeight: 20 } as const;
  return (
    <View style={{ gap: 12 }}>
      <View style={bioTableStyles.sheetHeader}>
        <Text style={{ color: theme.textStrong, fontSize: 18, fontWeight: '700', flex: 1 }}>How it is calculated</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          hitSlop={10}
          onPress={onClose}
          style={[bioTableStyles.closeBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Ionicons name="close" size={18} color={theme.textStrong} />
        </Pressable>
      </View>
      <ScrollView style={bioTableStyles.scroll} contentContainerStyle={bioTableStyles.scrollContent} showsVerticalScrollIndicator={false} nestedScrollEnabled>
        <Text style={body}>Biological age is an estimate of how old your body seems, based on your body measures and daily habits. It can be younger or older than your actual age.</Text>
        <Text style={body}>
          It starts from your age: this year minus your birth year. Each detail you entered then adds or takes off a few years. The total is capped between 3 years younger and 8 years older.
        </Text>
        <BioFactorTable title="What adds years" groups={BIO_ADD_GROUPS} theme={theme} scheme={scheme} />
        <BioFactorTable title="What takes off years" groups={BIO_SUB_GROUPS} theme={theme} scheme={scheme} />
        <Text style={[body, { fontSize: 12.5, lineHeight: 18 }]}>
          The card says how many of the nine details you entered and names any not entered yet. It is an estimate for your own tracking, not a medical measurement.
        </Text>
      </ScrollView>
    </View>
  );
}

const bioTableStyles = StyleSheet.create({
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  closeBtn: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { maxHeight: 460 },
  scrollContent: { gap: 14, paddingBottom: 12 },
  table: { borderRadius: 12, borderWidth: 1, overflow: 'hidden' },
  headerRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, gap: 8 },
  headerCell: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 },
  groupRow: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 12, gap: 8 },
  groupItems: { flex: 1 },
  subRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, gap: 8 },
  colFactor: { width: 66, paddingTop: 8 },
  colDetail: { flex: 1 },
  colYears: { width: 44, textAlign: 'right' },
  cellFactor: { fontSize: 12.5, fontWeight: '600' },
  cellDetail: { fontSize: 12.5, lineHeight: 17 },
  cellYears: { fontSize: 12.5, fontWeight: '700' },
});

const bioStyles = StyleSheet.create({
  headingRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 8 },
  infoBtn: { alignItems: 'center', justifyContent: 'center', transform: [{ translateY: 2 }] },
  infoText: { fontSize: 11, fontWeight: '700', lineHeight: 13 },
  card: { borderRadius: 15, borderWidth: 1, padding: 16, gap: 11 },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  value: { fontSize: 38, lineHeight: 45, fontWeight: '700', letterSpacing: -0.8 },
  unit: { fontSize: 13, lineHeight: 17, fontWeight: '600' },
  line: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  action: { marginTop: 6, fontSize: 14, fontWeight: '700' },
  factors: { borderRadius: 10, padding: 10, gap: 6 },
  factorsTitle: { fontSize: 12, lineHeight: 16, fontWeight: '700' },
  factorRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  factorLabel: { flex: 1, fontSize: 12, lineHeight: 16, fontWeight: '500' },
  factorYears: { fontSize: 12, lineHeight: 16, fontWeight: '700' },
  note: { fontSize: 11, lineHeight: 16, fontWeight: '400' },
});
