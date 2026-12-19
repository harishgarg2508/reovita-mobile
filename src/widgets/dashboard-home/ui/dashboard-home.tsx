  import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
  import { useQueryClient } from '@tanstack/react-query';
  import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
  import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Animated, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Text as SvgText } from 'react-native-svg';
  import { useSafeAreaInsets } from 'react-native-safe-area-context';

  import { queryKeys } from '@shared/api';
  import { useHome } from '@entities/home';
  import { useProfileCompleteness, type OnboardingStepKey } from '@entities/profile';
  import { stepHref, type OnboardingStepNumber } from '@features/onboarding-step';
import { QUICK_ACCESS_LIMIT, QuickAccessPicker, quickAccessItem, useQuickAccess, type QuickAccessItem } from '@features/quick-access';
  import { bmi, FamilyHealthSummary, useProfileStepSaved } from '@features/profile-details';
  import { useAccountProfiles, useActiveProfile, useIsFamilyView } from '@features/profile-switch';
import { SOCIAL_HOME } from '@features/social';
import { useMyHandle, useSocialUnread } from '@entities/social';
  import { PullIndicator, usePullToRefresh } from '@shared/ui/pull-to-refresh';
  import { SCORE_ZONES } from '@entities/score';
  import { useNotificationStream, useUnreadCount } from '@entities/notification';
  import { USE_NATIVE_DRIVER } from '@shared/lib';
  import { useIsOffline } from '@shared/lib/network-status';
  import { ProgressBar } from '@shared/ui/progress-bar';
  import { Skeleton } from '@shared/ui/skeleton';
import { goBackOr } from '@shared/ui/screen-back/screen-back-button';
import { StackIn } from '@shared/ui/stack-in';
  import { Gap, Rule, Type, useResolvedScheme } from '@shared/ui/theme';
  import { PremiumBadge, useSubscription } from '@entities/subscription';

  // Colours for the two themes, taken from the dashboard designs.
  const DARK = {
    bg: '#0F1115',
    card: '#181B20',
    border: '#2A2E37',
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
    bg: '#FFFFFF',
    card: '#FFFFFF',
    border: '#E8E6EF',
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
    return <View style={[styles.card, { backgroundColor: p.card, borderColor: p.border }, style]}>{children}</View>;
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
            borderBottomColor: p.border,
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

  // The three range bar segments shown in the Health Score hero card.
  const RANGE_SEGMENTS = [
    { key: 'critical', color: '#D6384B' },
    { key: 'watch', color: '#DDA026' },
    { key: 'normal', color: '#28964B' },
  ] as const;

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

  function partStatusColor(score: number | null, p: Palette): string {
    if (score === null) return p.purple;
    if (score >= 70) return '#1F7A3E';
    if (score >= 40) return '#B26A00';
    return p.red;
  }

  // The headline follows the score band: 70 and above is good, 40 to 69 needs some care, below 40 needs attention.
  function heroTitle(score: number | null): string {
    if (score === null) return "Let's get started";
    if (score >= 70) return 'Good Health!';
    if (score >= 40) return 'Keep Improving';
    return 'Needs Attention';
  }

  function heroSubtitle(score: number): string {
    if (score >= 70) return "Keep going, you're on the right track.";
    if (score >= 40) return 'A few steps will lift your score.';
    return 'Review your lifestyle and reports with your doctor.';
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
    const home = useHome();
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
        <View style={[styles.container, { backgroundColor: p.bg, paddingTop: insets.top + 20 }]}>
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

    return (
      <ScrollView
        ref={scrollRef}
        {...pullRefresh.listProps}
        {...pullRefresh.touch}
        refreshControl={Platform.OS === 'web' || offline ? undefined : <RefreshControl refreshing={nativeRefreshing} onRefresh={refreshFromPhone} />}
        contentContainerStyle={[
          styles.container,
          // Offline, the banner above already sits below the status bar, so the header starts right under it.
          { backgroundColor: p.bg, paddingTop: offline ? 0 : Math.max(insets.top, 20) + 8, paddingBottom: Math.max(insets.bottom, 16) + 84 },
        ]}>
        <PullIndicator pull={pullRefresh.pull} busy={pullRefresh.busy} />
        {banner}
        <View style={styles.header}>
          {greeting}
          <View style={styles.headerActions}>
            {/* The calendar and notifications belong to the account's own data; a family view does not show them. */}
            {familyView ? null : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Calendar"
                onPress={() => router.push('/(app)/calendar')}
                style={[styles.bellBtn, { backgroundColor: p.card, borderColor: p.border }]}>
                <Ionicons name="calendar-outline" size={20} color={p.text} />
              </Pressable>
            )}
            {familyView ? null : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Notifications"
                onPress={() => router.push('/(app)/notifications')}
                style={[styles.bellBtn, { backgroundColor: p.card, borderColor: p.border }]}>
                <Ionicons name="notifications-outline" size={20} color={p.text} />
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
              style={[styles.profile, { backgroundColor: p.card, borderColor: p.border }]}>
              <View style={styles.rowTop}>
                <Text style={[styles.cardTitle, styles.flex, { color: p.text }]}>Complete your profile</Text>
                <Ionicons name="chevron-forward" size={20} color={p.purple} />
              </View>
              <ProgressBar percent={data.percent} />
              <Text style={[styles.cardText, { color: p.muted }]}>{data.percent}% complete</Text>
            </Pressable>
          ) : null}

          {familyView ? <FamilyHealthSummary displayName={familyName} /> : (
          <>
          {/* Hero: the health score, 3-segment range bar, and link to history. */}
          <View
            style={[
              styles.hero,
              {
                backgroundColor: scheme === 'dark' ? p.card : '#EEF8F2',
                borderColor: p.border,
              },
            ]}>
            <View style={[designStyles.cardRule, { backgroundColor: p.border }]} />
            <View style={styles.heroTop}>
              <View style={designStyles.labelRow}>
                <Text style={[designStyles.heroKicker, { color: p.muted }]}>HEALTH SCORE</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="How is the score calculated" onPress={() => setScoreInfoOpen(true)} hitSlop={8}>
                  <Ionicons name="information-circle-outline" size={16} color={p.muted} />
                </Pressable>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Score history" onPress={() => router.push('/(app)/health-score')} hitSlop={8} style={styles.historyLink}>
                <Text style={[Type.label, { color: scheme === 'dark' ? '#6FD08C' : BRAND_GREEN }]}>History</Text>
                <Ionicons name="arrow-forward" size={14} color={scheme === 'dark' ? '#6FD08C' : BRAND_GREEN} />
              </Pressable>
            </View>
            {(() => {
              const heroScore = data?.health_score ? Number(data.health_score) : null;
              const zone = heroScore === null ? null : SCORE_ZONES.find((z) => heroScore <= z.to) ?? null;
              const pointerPct = heroScore !== null ? Math.min(94, Math.max(6, heroScore)) : null;
              return (
                <View style={designStyles.heroLeft}>
                  <Text style={[designStyles.heroTitle, { color: p.text }]}>{partialScore ? 'Partial score' : heroTitle(heroScore)}</Text>
                  <Text style={[designStyles.heroSub, { color: p.muted }]}>
                    {partialScore
                      ? 'Based on your lifestyle and conditions only. Add a lab report to complete it.'
                      : heroScore !== null
                        ? heroSubtitle(heroScore)
                        : (data?.unlock_lines[0] ?? 'Add your details to see your score.')}
                  </Text>

                  <View style={designStyles.rangeWrap}>
                    <View style={designStyles.pointerTrack}>
                      {pointerPct !== null ? (
                        <View style={[designStyles.pointerAnchor, { left: `${pointerPct}%` }]}>
                          <Ionicons name="caret-down" size={13} color={p.text} />
                        </View>
                      ) : null}
                    </View>
                    <View style={designStyles.segmentRow}>
                      {RANGE_SEGMENTS.map((seg) => (
                        <View
                          key={seg.key}
                          style={[
                            designStyles.segmentBar,
                            { backgroundColor: seg.color, opacity: heroScore === null ? 0.35 : 1 },
                          ]}
                        />
                      ))}
                    </View>
                  </View>

                  <View style={designStyles.rangeFooter}>
                    <Text style={[designStyles.heroKicker, { color: p.muted }]}>HEALTH RANGE</Text>
                    {zone ? (
                      <View style={[designStyles.pill, { backgroundColor: zone.color + '20' }]}>
                        <View style={[designStyles.dot, { backgroundColor: zone.color }]} />
                        <Text style={[Type.label, { color: zone.color }]}>{zone.word}</Text>
                      </View>
                    ) : (
                      <View style={[designStyles.pill, { backgroundColor: p.track }]}>
                        <Text style={[Type.label, { color: p.muted }]}>Not scored</Text>
                      </View>
                    )}
                  </View>
                </View>
              );
            })()}
            <View style={[designStyles.cardRule, { backgroundColor: p.border }]} />
          </View>

          <View style={designStyles.overviewSection}>
            <View style={designStyles.overviewRow}>
            {PART_CARDS.map((part) => {
              const score = data?.health_score_parts?.[part.key] ?? null;
              const color = partStatusColor(score, p);
              const iconColor = scheme === 'dark' ? '#6FD08C' : BRAND_GREEN;
              return (
                <Pressable
                  key={part.key}
                  accessibilityRole="button"
                  accessibilityLabel={`${part.label}: ${partStatus(score)}`}
                  onPress={() =>
                    router.push(part.route === '/(app)/reports/upload' ? part.route : { pathname: part.route, params: { edit: 'true' } })
                  }
                  style={[designStyles.overviewCard, { backgroundColor: p.card, borderColor: scheme === 'dark' ? p.border : '#D6DCE4' }]}>
                  <View style={designStyles.overviewTop}>
                    <Ionicons name={part.icon} size={20} color={iconColor} />
                    <Ionicons name="chevron-forward" size={14} color={p.muted} />
                  </View>
                  <Text style={[designStyles.overviewLabel, { color: p.text }]}>{part.label}</Text>
                  <View style={designStyles.statusRow}>
                    <View style={[designStyles.dot, { backgroundColor: color }]} />
                    <Text style={[Type.small, { color }]}>{partStatus(score)}</Text>
                  </View>
                </Pressable>
              );
            })}
            </View>
          </View>
          </>
          )}

        {familyView ? null : (
          <>
          <View style={styles.toolsList}>
            <MetricTiles p={p} scheme={scheme} offline={offline} familyView={familyView} lockedFor={lockedFor} />
          </View>
          </>
        )}

        <DashboardFooter p={p} scheme={scheme} />

        <Modal visible={scoreInfoOpen} animationType="fade" transparent onRequestClose={() => setScoreInfoOpen(false)}>
          <Pressable style={styles.infoBackdrop} onPress={() => setScoreInfoOpen(false)}>
            <Pressable style={[styles.infoSheet, { backgroundColor: p.card, borderColor: p.border, maxHeight: '85%' }]} onPress={() => undefined}>
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.infoBody}>
              <Text style={[styles.cardTitle, { color: p.text }]}>How your score is calculated</Text>
              <Text style={[styles.cardText, { color: p.muted }]}>
                Your score is shown as an indicator, Normal, Watch or Critical, from the three parts below. A part only counts once you have
                added its information. Until a lab report is added, the score is labelled Partial, because it covers only lifestyle and conditions.
              </Text>
              <Text style={[styles.infoHead, { color: p.text }]}>Lifestyle</Text>
              <Text style={[styles.cardText, { color: p.muted }]}>
                Smoking lowers this part the most, then no exercise, high stress and too little sleep. Mostly sitting, a lot of sleep and having
                stopped smoking lower it a little.
              </Text>
              <Text style={[styles.infoHead, { color: p.text }]}>Medical history</Text>
              <Text style={[styles.cardText, { color: p.muted }]}>
                Each condition you have lowers this part. Heart and kidney disease lower it the most, then diabetes and high blood pressure,
                then thyroid conditions. Family history and medications are saved, but they do not change the score yet.
              </Text>
              <Text style={[styles.infoHead, { color: p.text }]}>Lab reports</Text>
              <Text style={[styles.cardText, { color: p.muted }]}>
                Each result counts by its indicator: Normal counts the most, then Watch, then High or Low, then Critical. Results are grouped
                (blood count, cardiovascular, metabolic, inflammatory, thyroid, kidney, and other), and each group is averaged. Results older
                than a year count half, and results older than two years are not counted.
              </Text>
              <Text style={[styles.infoHead, { color: p.text }]}>Note</Text>
              <Text style={[styles.cardText, { color: p.muted }]}>
                This weighting is provisional and is being reviewed by a clinician. It is not a diagnosis.
              </Text>
              <Text style={[styles.infoHead, { color: p.text }]}>Total</Text>
              <Text style={[styles.cardText, { color: p.muted }]}>
                The average of the parts you have, shown as one of these indicators:
              </Text>
              {/* The same three bands and colours as the dial and the history graph. */}
              <View style={styles.legend}>
                {[...SCORE_ZONES].reverse().map((zone) => (
                  <View key={zone.word} style={styles.legendRow}>
                    <View style={[styles.legendDot, { backgroundColor: zone.color }]} />
                    <Text style={[styles.cardText, { color: p.muted }]}>
                      <Text style={{ color: zone.color, fontWeight: '800' }}>{zone.word}</Text>
                      {zone.word === 'Normal' ? ': you are on track' : zone.word === 'Watch' ? ': worth some attention' : ': needs attention soon'}
                    </Text>
                  </View>
                ))}
              </View>
              </ScrollView>
              <Pressable accessibilityRole="button" onPress={() => setScoreInfoOpen(false)} style={styles.infoClose}>
                <Text style={styles.infoCloseText}>Got it</Text>
              </Pressable>
            </Pressable>
          </Pressable>
        </Modal>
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

function MetricTiles({ p, scheme, offline, familyView, lockedFor }: { p: Palette; scheme: 'light' | 'dark'; offline: boolean; familyView: boolean; lockedFor: (feature: string) => boolean }) {
  const router = useRouter();
  const tileBg = scheme === 'dark' ? '#0F2A1C' : '#E6F5EC';
  const tileIcon = scheme === 'dark' ? '#6FD08C' : BRAND_GREEN;
  // The tiles the person chose on the Metrics and tools screen, hidden when this view cannot show them.
  const quickIds = useQuickAccess();
  const quickItems = quickIds
    .map((id) => quickAccessItem(id))
    .filter((item): item is QuickAccessItem => !!item && !(familyView && !!item.hideWhenFamily) && !(offline && !!item.hideWhenOffline));
  const isLocked = (item: QuickAccessItem) => !!item.feature && lockedFor(item.feature);
  const openQuick = (item: QuickAccessItem) => (isLocked(item) ? router.push('/(app)/settings/subscription' as never) : router.push(withReturn(item.route, '/dashboard')));
  const row = (title: string, subtitle: string | null, icon: React.ComponentProps<typeof Ionicons>['name'], onPress: () => void, tall = false, locked = false) => (
    <Pressable key={title} accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={[designStyles.tile, { backgroundColor: p.card, borderColor: scheme === 'dark' ? p.border : '#D6DCE4' }, tall ? { padding: 10 } : null]}>
      <View style={[designStyles.tileIcon, { backgroundColor: tileBg }]}>
        <Ionicons name={icon} size={20} color={tileIcon} />
      </View>
      <View style={designStyles.flex}>
        <Text style={[designStyles.tileTitle, { color: p.text }, tall ? { fontSize: 17 } : null]}>{title}</Text>
        {subtitle ? <Text style={[Type.small, { color: p.muted }]}>{subtitle}</Text> : null}
      </View>
      {locked ? <PremiumBadge /> : <Ionicons name="chevron-forward" size={18} color={p.muted} />}
    </Pressable>
  );
  return (
    <View style={designStyles.metricsSection}>
      <View style={styles.metricHead}>
        <Text style={[designStyles.sectionHeading, { color: p.text }]}>Metrics and tools</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Explore all metrics and tools" onPress={() => router.push('/(app)/metrics' as never)} hitSlop={10} style={styles.exploreLink}>
          <Text style={[styles.exploreText, { color: scheme === 'dark' ? '#6FD08C' : BRAND_GREEN }]}>Explore all</Text>
          <Ionicons name="arrow-forward" size={14} color={scheme === 'dark' ? '#6FD08C' : BRAND_GREEN} />
        </Pressable>
      </View>
      {quickItems.length === 0 ? (
        <Text style={[Type.small, { color: p.muted }]}>No tiles are showing. Tap Edit on Metrics and tools to choose up to 4.</Text>
      ) : (
        <>
          <View style={designStyles.bento}>
            {quickItems[0] ? (
              <Pressable accessibilityRole="button" accessibilityLabel={quickItems[0].title} onPress={() => openQuick(quickItems[0])} style={[designStyles.bentoBig, { backgroundColor: scheme === 'dark' ? p.card : '#EEF8F2', borderColor: scheme === 'dark' ? p.border : '#D6DCE4' }]}>
                <View style={designStyles.bentoTop}>
                  <View style={[designStyles.tileIcon, { backgroundColor: tileBg }]}>
                    <Ionicons name={quickItems[0].icon} size={20} color={tileIcon} />
                  </View>
                  {isLocked(quickItems[0]) ? <PremiumBadge /> : (
                    <View style={designStyles.diagArrow}>
                      <Ionicons name="arrow-up-outline" size={17} color={p.muted} />
                    </View>
                  )}
                </View>
                <View>
                  <Text style={[designStyles.bigTitle, { color: p.text }]}>{quickItems[0].title}</Text>
                  <Text style={[Type.small, { color: p.muted }]}>{quickItems[0].subtitle}</Text>
                </View>
              </Pressable>
            ) : null}
            {quickItems.length > 1 ? (
              <View style={designStyles.bentoSide}>
                {quickItems.slice(1, 3).map((item) => row(item.title, null, item.icon, () => openQuick(item), false, isLocked(item)))}
              </View>
            ) : null}
          </View>
          {quickItems[3] ? row(quickItems[3].title, null, quickItems[3].icon, () => openQuick(quickItems[3]), true, isLocked(quickItems[3])) : null}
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
                icon="journal-outline"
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
          contentContainerStyle={[styles.container, { backgroundColor: p.bg, gap: 0, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 20) + 40 }]}>
          {editing ? <QuickAccessPicker familyView={familyView} offline={offline} onReorderChange={setReordering} onReset={() => router.replace('/(app)/metrics' as never)} /> : <ToolRowsGroups p={p} scheme={scheme} offline={offline} familyView={familyView} lockedFor={lockedFor} openPremium={openPremium} reportsCount={home.data?.reports_count ?? 0} />}
        </ScrollView>
      </View>
    );
  }


  const styles = StyleSheet.create({
  heroGauge: { alignItems: 'center', gap: 6 },
  scorePill: { paddingHorizontal: 14, paddingVertical: 4, borderRadius: 999 },
    // Even 24px gap between top-level sections, matching Figma Home content.
    container: { paddingHorizontal: 22, gap: 24, flexGrow: 1 },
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
    infoBackdrop: { flex: 1, backgroundColor: 'rgba(15, 12, 24, 0.45)', justifyContent: 'center', padding: 20, ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' } as object) : {}), },
    infoSheet: { borderRadius: 22, borderWidth: 1, padding: 20, gap: 8, flexShrink: 1 },
    infoBody: { gap: 8, paddingBottom: 4 },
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
      borderBottomWidth: Rule,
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

const designStyles = StyleSheet.create({
  flex: { flex: 1 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  cardRule: { height: 1, width: '100%' },
  heroKicker: { fontSize: 10, fontWeight: '500', letterSpacing: 1 },
  heroLeft: { gap: 7 },
  heroTitle: { fontSize: 38, lineHeight: 46, fontWeight: '700', letterSpacing: -0.6 },
  heroSub: { fontSize: 13, lineHeight: 16 },
  rangeWrap: { marginTop: 2, gap: 2 },
  pointerTrack: { height: 14, position: 'relative' },
  pointerAnchor: { position: 'absolute', top: 0, marginLeft: -6.5 },
  segmentRow: { flexDirection: 'row', gap: 6 },
  segmentBar: { flex: 1, height: 8, borderRadius: 4 },
  rangeFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 30 },
  overviewSection: { gap: 9 },
  metricsSection: { gap: 10 },
  sectionHeading: { fontSize: 22, lineHeight: 27, fontWeight: '700', letterSpacing: -0.4 },
  overviewRow: { flexDirection: 'row', gap: 7 },
  overviewCard: { flex: 1, borderWidth: 1, borderRadius: 5, paddingHorizontal: 9, paddingVertical: 12, gap: 5 },
  overviewTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  overviewLabel: { fontSize: 12, fontWeight: '600' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  bento: { flexDirection: 'row', gap: 7 },
  quickList: { gap: 7 },
  bentoBig: { flex: 1, borderWidth: 1, borderRadius: 16, padding: 10, justifyContent: 'space-between', minHeight: 104 },
  bentoTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  diagArrow: { transform: [{ rotate: '45deg' }] },
  bentoSide: { width: 168, gap: 7 },
  bigTitle: { fontSize: 18, fontWeight: '600' },
  tile: { flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 1, borderRadius: 12, paddingHorizontal: 9, paddingVertical: 8 },
  tileIcon: { width: 30, height: 30, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tileTitle: { fontSize: 13, fontWeight: '600' },
});

// The CSS monospace stack (ui-monospace, Menlo, Consolas, ...) as the platform's own monospace font: React Native takes one family name.

// Ink footer from the Reovita website: the wordmark, three link columns and the legal lines. The colours are the site's, fixed in both themes.
function DashboardFooter({ p, scheme }: { p: Palette; scheme: 'light' | 'dark' }) {
  const markRgb = scheme === 'dark' ? '#FFFFFF' : '#14121C';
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
    <View style={[footerStyles.footer, { borderTopColor: p.border }]}>
      <Text style={[footerStyles.legal, { color: p.muted }]}>© {new Date().getFullYear()} Reovita. All rights reserved.</Text>
      <Text style={[footerStyles.legal, { color: p.muted }]}>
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
              <Stop offset="0" stopColor={markRgb} stopOpacity={scheme === 'dark' ? '0.13' : '0.09'} />
              <Stop offset="0.55" stopColor={markRgb} stopOpacity={scheme === 'dark' ? '0.07' : '0.045'} />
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
