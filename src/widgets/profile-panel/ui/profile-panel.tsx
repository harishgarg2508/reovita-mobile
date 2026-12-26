import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useFocusEffect, useRouter } from 'expo-router';
import { type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import QRCode from 'react-native-qrcode-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useConsentGrants, useGrantConsentType, useRevokeConsent, type ConsentType } from '@entities/consent';
import { selectThemeMode, themeModeSet, type ThemeMode } from '@entities/preferences';
import { useCurrentSubject } from '@entities/subject';
import { useDeactivateAccount } from '@features/account-deactivate';
import { ProfileDetailsCard } from '@features/profile-details';
import { AddProfileSheet, ProfileMenu } from '@features/profile-switch';
import {
  REOVITA_APP_NAME,
  REOVITA_LOGO_URL,
  shareHealthCode,
  tapConfirm,
  useScrollToTopOnFocus,
  type QrSvgRef,
} from '@shared/lib';
import { ConfirmDialog } from '@shared/ui';
import { Gap, Rule, Type, usePalette, useResolvedScheme, type Palette } from '@shared/ui/theme';
import { Skeleton } from '@shared/ui/skeleton';
import { BottomSheet } from '@shared/ui/bottom-sheet';
import { useSubscription } from '@entities/subscription';

// What turning each permission off costs the user. Shown in the popup before the change.
const REVOKE_COPY: Partial<Record<ConsentType, { title: string; message: string; confirmLabel: string; destructive: boolean }>> = {
  health_data: {
    title: 'Turn off health data access?',
    message:
      'Your dashboard, health reports, health score and timeline will not be available until you turn this back on. Your data is kept.',
    confirmLabel: 'Turn off',
    destructive: true,
  },
  llm_processing: {
    title: 'Turn off LLM processing?',
    message: 'Reports will not be interpreted by AI. You can turn it back on anytime.',
    confirmLabel: 'Turn off',
    destructive: true,
  },
};

// Consent types the subject can switch here. Each maps to one consent record on the server.
const PERMISSIONS: { type: ConsentType; title: string; body: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  {
    type: 'health_data',
    title: 'Health Data Access',
    body: 'Allow this app to view your health records (e.g. steps, reports).',
    icon: 'heart-outline',
  },
  {
    type: 'llm_processing',
    title: 'LLM Processing',
    body: 'Allow AI features to analyze your health data and provide personalized insights.',
    icon: 'sparkles-outline',
  },
];

type ActiveSheet = null | 'code' | 'details' | 'preferences' | 'permissions' | 'danger';

// The three theme choices in the Preferences sheet.
const THEME_OPTIONS: { key: ThemeMode; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'light', label: 'Light', icon: 'sunny-outline' },
  { key: 'dark', label: 'Dark', icon: 'moon-outline' },
  { key: 'system', label: 'System', icon: 'phone-portrait-outline' },
];

// Profile tab: big section buttons that open each detail group in a focused sheet.
export function ProfilePanel({ onSignOut, signingOut = false }: { onSignOut: () => void; signingOut?: boolean }) {
  const p = usePalette();
  const scheme = useResolvedScheme();
  const styles = useMemo(() => makeStyles(p, scheme), [p, scheme]);
  const dispatch = useDispatch();
  const themeMode = useSelector(selectThemeMode);
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  useScrollToTopOnFocus(scrollRef);
  const router = useRouter();
  const plan = useSubscription();
  const subject = useCurrentSubject();
  const consents = useConsentGrants();
  const revoke = useRevokeConsent();
  const grant = useGrantConsentType();
  const deactivate = useDeactivateAccount();

  const [activeSheet, setActiveSheet] = useState<ActiveSheet>(null);
  // The popup currently open: deactivation, or turning a permission off.
  const [dialog, setDialog] = useState<null | { kind: 'deactivate' } | { kind: 'revoke'; type: ConsentType }>(null);

  // Close any open detail sheet when navigating away (e.g. tapping Edit inside My details or Upgrade inside Plan).
  useFocusEffect(
    useCallback(() => {
      return () => setActiveSheet(null);
    }, []),
  );

  // Hides the account and its data. Nothing is deleted, and signing in again with Recover restores it.
  function confirmDeactivate() {
    setActiveSheet(null);
    setDialog({ kind: 'deactivate' });
  }

  function onDialogConfirm() {
    if (!dialog) return;
    if (dialog.kind === 'deactivate') {
      deactivate.mutate(undefined, {
        onSuccess: () => {
          setDialog(null);
          onSignOut();
        },
      });
      return;
    }
    revoke.mutate(dialog.type, { onSuccess: () => setDialog(null), onError: () => setDialog(null) });
  }

  const dialogCopy =
    dialog?.kind === 'deactivate'
      ? {
          title: 'Deactivate your account?',
          message:
            'Your account and health data will be hidden, and you will not be able to use the app until you recover it. Nothing is deleted. Sign in again and choose Recover to restore it.',
          confirmLabel: 'Deactivate',
          destructive: true,
        }
      : dialog?.kind === 'revoke'
        ? REVOKE_COPY[dialog.type] ?? {
            title: 'Turn off this permission?',
            message: 'The app will stop using this data until you turn it on again.',
            confirmLabel: 'Turn off',
            destructive: true,
          }
        : null;

  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  const codename = subject.data?.codename;
  const qrRef = useRef<QrSvgRef | null>(null);
  // The profile list that opens from the profile card, and the sheet for adding a profile.
  const [profilesOpen, setProfilesOpen] = useState(false);
  const [addingProfile, setAddingProfile] = useState(false);

  async function copyCode() {
    if (!codename) return;
    tapConfirm();
    await Clipboard.setStringAsync(codename);
    setCopied(true);
  }

  function shareCode() {
    if (!codename) return;
    tapConfirm();
    void shareHealthCode(codename, qrRef.current);
  }

  // Switch on: grant right here. Switch off: close the sheet and show the warning popup before revoking.
  function togglePermission(type: ConsentType, granted: boolean) {
    if (!granted) {
      grant.mutate(type);
      return;
    }
    setActiveSheet(null);
    setDialog({ kind: 'revoke', type });
  }

  return (
    <ScrollView
      ref={scrollRef}
      style={styles.scroll}
      contentContainerStyle={[styles.container, { paddingTop: Math.max(insets.top, 20) + 8, paddingBottom: insets.bottom + 120 }]}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>Profile</Text>
          <Text style={styles.subtitle}>Manage your account, health details and privacy.</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Switch profile" hitSlop={8} onPress={() => setProfilesOpen(true)} style={styles.groupBtn}>
          <Ionicons name="people-outline" size={20} color={p.accent} />
          <Ionicons name="chevron-forward" size={14} color={p.accent} />
        </Pressable>
      </View>

      {/* Big section buttons: each opens its full details in a sheet. */}
      <View style={styles.menuList}>
        <ProfileMenuButton
          p={p}
          styles={styles}
          icon="qr-code-outline"
          title="Health Code & QR"
          subtitle={codename ? `Code: ${codename}` : 'View QR code, copy or share'}
          onPress={() => setActiveSheet('code')}
        />
        <ProfileMenuButton
          p={p}
          styles={styles}
          icon="person-outline"
          title="My Details"
          subtitle="Basics, medical history & lifestyle"
          onPress={() => setActiveSheet('details')}
        />
        <ProfileMenuButton
          p={p}
          styles={styles}
          icon="chatbubble-ellipses-outline"
          title="Ask AI"
          subtitle="Offline questions on this phone"
          onPress={() => router.push('/(app)/ask-ai' as never)}
        />
        <ProfileMenuButton
          p={p}
          styles={styles}
          icon="hardware-chip-outline"
          title="AI Models"
          subtitle="Download models to this phone"
          onPress={() => router.push('/(app)/ai-models' as never)}
        />
        <ProfileMenuButton
          p={p}
          styles={styles}
          icon="color-palette-outline"
          title="Preferences"
          subtitle={`Theme: ${THEME_OPTIONS.find((o) => o.key === themeMode)?.label ?? 'System'}`}
          onPress={() => setActiveSheet('preferences')}
        />
        <ProfileMenuButton
          p={p}
          styles={styles}
          icon="diamond-outline"
          title="Subscription & Plan"
          subtitle={plan.locked ? 'Free plan · See the plans and your usage' : (plan.data?.plan_label ?? 'Paid') + ' plan · See the plans and your usage'}
          badge={plan.data?.plan_label ?? 'Free'}
          onPress={() => router.push('/(app)/settings/subscription' as never)}
        />
        <ProfileMenuButton
          p={p}
          styles={styles}
          icon="shield-checkmark-outline"
          title="Permissions & Privacy"
          subtitle="Health data access & AI processing"
          onPress={() => setActiveSheet('permissions')}
        />
        <ProfileMenuButton
          p={p}
          styles={styles}
          icon="warning-outline"
          title="Account & Danger Zone"
          subtitle="Deactivate your account"
          danger
          onPress={() => setActiveSheet('danger')}
        />
      </View>

      {/* Log out sits below the section buttons. */}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ busy: signingOut, disabled: signingOut }}
        disabled={signingOut}
        onPress={onSignOut}
        style={({ pressed }) => [styles.logout, pressed && { opacity: 0.78 }, signingOut && { opacity: 0.6 }]}>
        {signingOut ? (
          <ActivityIndicator size="small" color={p.red} />
        ) : (
          <>
            <Ionicons name="log-out-outline" size={20} color={p.red} />
            <Text style={styles.logoutText}>Log out</Text>
          </>
        )}
      </Pressable>

      {/* Profiles switcher sheet */}
      <BottomSheet visible={profilesOpen} onClose={() => setProfilesOpen(false)}>
        <Text style={styles.sheetTitle}>Profiles</Text>
        <ProfileMenu
          onClose={() => setProfilesOpen(false)}
          onAdd={() => {
            if (plan.locked) {
              setProfilesOpen(false);
              setTimeout(() => router.push('/(app)/settings/subscription' as never), 250);
            } else {
              setAddingProfile(true);
            }
          }}
        />
        <AddProfileSheet visible={addingProfile} onClose={() => setAddingProfile(false)} />
      </BottomSheet>

      {/* Health Code & QR sheet */}
      <BottomSheet visible={activeSheet === 'code'} onClose={() => setActiveSheet(null)}>
        <View style={styles.brandRow}>
          <Image source={{ uri: REOVITA_LOGO_URL }} style={styles.brandLogo} />
          <Text style={styles.brandName}>{REOVITA_APP_NAME}</Text>
        </View>
        <Text style={styles.sheetTitle}>Health Code & QR</Text>
        <Text style={styles.sectionLine}>Show this code to link your health records.</Text>
        <View style={styles.codeSection}>
          {subject.isLoading ? (
            <Skeleton height={150} />
          ) : (
            <View style={styles.codeRow}>
              {codename ? (
                <View style={styles.qrBox}>
                  {/* The QR keeps a white background and black modules in both themes, so it scans. */}
                  <QRCode
                    value={codename}
                    size={132}
                    color="#171717"
                    backgroundColor="#FFFFFF"
                    logo={{ uri: REOVITA_LOGO_URL }}
                    logoSize={28}
                    logoBackgroundColor="#FFFFFF"
                    logoMargin={3}
                    logoBorderRadius={6}
                    getRef={(ref: unknown) => {
                      qrRef.current = (ref as QrSvgRef | null) ?? null;
                    }}
                  />
                </View>
              ) : null}
              <View style={styles.codeSide}>
                <Text style={styles.codeLabel}>Your unique code</Text>
                <Text selectable style={styles.code}>
                  {codename ?? '-'}
                </Text>
                <Pressable accessibilityRole="button" onPress={copyCode} disabled={!codename} style={styles.outlineBtn}>
                  <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={16} color={p.accent} />
                  <Text style={styles.outlineBtnText}>{copied ? 'Copied' : 'Copy code'}</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={shareCode} disabled={!codename} style={styles.solidBtn}>
                  <Ionicons name="share-social-outline" size={16} color={p.onAccent} />
                  <Text style={styles.solidBtnText}>Share code</Text>
                </Pressable>
              </View>
            </View>
          )}
          {subject.isError ? <Text style={styles.error}>Could not load your code. Reopen this tab to try again.</Text> : null}
        </View>
      </BottomSheet>

      {/* My Details sheet */}
      <BottomSheet visible={activeSheet === 'details'} onClose={() => setActiveSheet(null)} dragHandleOnly swipeToClose={false}>
        <ScrollView style={styles.detailsScroll} contentContainerStyle={styles.detailsScrollContent} showsVerticalScrollIndicator={false}>
          <ProfileDetailsCard />
        </ScrollView>
      </BottomSheet>


      {/* Preferences sheet: light, dark or follow the system */}
      <BottomSheet visible={activeSheet === 'preferences'} onClose={() => setActiveSheet(null)}>
        <Text style={styles.sheetTitle}>Preferences</Text>
        <Text style={styles.sectionLine}>Choose how Reovita looks on this device.</Text>
        <View style={styles.permList}>
          {THEME_OPTIONS.map((option) => {
            const selected = themeMode === option.key;
            return (
              <Pressable
                key={option.key}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => dispatch(themeModeSet(option.key))}
                style={styles.permRow}>
                <View style={styles.permIcon}>
                  <Ionicons name={option.icon} size={22} color={p.accent} />
                </View>
                <Text style={[styles.permRowTitle, { flex: 1 }]}>{option.label}</Text>
                {selected ? <Ionicons name="checkmark-circle" size={22} color={p.accent} /> : null}
              </Pressable>
            );
          })}
        </View>
      </BottomSheet>

      {/* Permissions & Privacy sheet */}
      <BottomSheet visible={activeSheet === 'permissions'} onClose={() => setActiveSheet(null)}>
        <Text style={styles.sheetTitle}>Permissions</Text>
        <Text style={styles.sectionLine}>You can control what data and features are accessible to this application.</Text>
        {consents.isLoading ? <Skeleton height={72} /> : null}
        <View style={styles.permList}>
          {PERMISSIONS.map((item) => {
            const granted = consents.granted.has(item.type);
            return (
              <View key={item.type} style={styles.permRow}>
                <View style={styles.permIcon}>
                  <Ionicons name={item.icon} size={22} color={p.accent} />
                </View>
                <View style={styles.permText}>
                  <Text style={styles.permRowTitle}>{item.title}</Text>
                  <Text style={styles.permRowBody}>{item.body}</Text>
                </View>
                <Switch
                  accessibilityLabel={item.title}
                  value={granted}
                  disabled={grant.isPending || revoke.isPending}
                  onValueChange={() => togglePermission(item.type, granted)}
                  trackColor={{ false: p.border, true: p.accent }}
                  thumbColor="#FFFFFF"
                />
              </View>
            );
          })}
        </View>
        {consents.isError ? <Text style={styles.error}>Could not load your permissions.</Text> : null}
      </BottomSheet>

      {/* Danger Zone sheet */}
      <BottomSheet visible={activeSheet === 'danger'} onClose={() => setActiveSheet(null)}>
        <Text style={styles.dangerTitle}>Danger zone</Text>
        <Text style={styles.dangerBody}>
          Deactivating hides your account and health data from the app. Nothing is deleted, and you can recover it anytime by
          signing in and choosing Recover.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={confirmDeactivate}
          disabled={deactivate.isPending}
          style={styles.dangerBtn}>
          <Text style={styles.dangerBtnText}>{deactivate.isPending ? 'Deactivating...' : 'Deactivate account'}</Text>
        </Pressable>
        {deactivate.isError ? <Text style={styles.error}>Could not deactivate the account. Try again.</Text> : null}
      </BottomSheet>

      <ConfirmDialog
        visible={dialog !== null}
        title={dialogCopy?.title ?? ''}
        message={dialogCopy?.message ?? ''}
        confirmLabel={dialogCopy?.confirmLabel ?? 'Confirm'}
        destructive={dialogCopy?.destructive ?? true}
        busy={deactivate.isPending || revoke.isPending}
        onConfirm={onDialogConfirm}
        onCancel={() => setDialog(null)}
      />
    </ScrollView>
  );
}

function ProfileMenuButton({
  p,
  styles,
  icon,
  title,
  subtitle,
  badge,
  danger = false,
  onPress,
}: {
  p: Palette;
  styles: ReturnType<typeof makeStyles>;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  badge?: string;
  danger?: boolean;
  onPress: () => void;
}) {
  const iconColor = danger ? p.red : p.accent;
  const iconBg = danger ? 'rgba(220, 38, 38, 0.12)' : p.accentSoft;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.menuBtn, danger && styles.menuBtnDanger, pressed && { opacity: 0.8 }]}>
      <View style={[styles.menuIconWrap, { backgroundColor: iconBg }]}>
        <Ionicons name={icon} size={22} color={iconColor} />
      </View>
      <View style={styles.menuText}>
        <Text style={[styles.menuTitle, danger && { color: p.red }]}>{title}</Text>
        <Text style={styles.menuSub} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      {badge ? (
        <View style={[styles.menuBadge, { backgroundColor: p.accentSoft }]}>
          <Text style={[styles.menuBadgeText, { color: p.accent }]}>{badge}</Text>
        </View>
      ) : null}
      <Ionicons name="chevron-forward" size={18} color={danger ? p.red : p.muted} />
    </Pressable>
  );
}

function makeStyles(p: Palette, scheme: 'light' | 'dark') {
  return StyleSheet.create({
    scroll: { flex: 1, backgroundColor: p.bg },
    container: { paddingHorizontal: Gap.edge, gap: Gap.group },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    headerText: { flex: 1, gap: 4 },
    groupBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      height: 44,
      paddingHorizontal: 14,
      borderRadius: 22,
      backgroundColor: p.glassCard,
      borderWidth: 1,
      borderColor: p.glassBorder,
    },
    title: { ...Type.display, color: p.textStrong },
    subtitle: { ...Type.body, color: p.muted },
    menuList: { gap: 12 },
    menuBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      minHeight: 80,
      paddingHorizontal: 16,
      paddingVertical: 16,
      borderRadius: 22,
      backgroundColor: scheme === 'light' ? 'rgba(255, 255, 255, 0.92)' : p.glassCard,
      borderWidth: 1,
      borderColor: p.glassBorder,
    },
    menuBtnDanger: {
      borderColor: 'rgba(220, 38, 38, 0.28)',
    },
    menuIconWrap: {
      width: 46,
      height: 46,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    menuText: { flex: 1, gap: 3 },
    menuTitle: { fontSize: 16, fontWeight: '700', color: p.textStrong },
    menuSub: { ...Type.small, color: p.muted },
    menuBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    menuBadgeText: { fontSize: 12, fontWeight: '700' },
    brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
    brandLogo: { width: 22, height: 22, borderRadius: 6 },
    brandName: { ...Type.label, color: p.accent, letterSpacing: 0.3 },
    sheetTitle: { ...Type.title, color: p.textStrong },
    detailsScroll: { maxHeight: 520 },
    detailsScrollContent: { paddingBottom: 8 },
    // The QR and the code: no frame around them. The QR keeps a thin frame because it is a picture.
    codeSection: { gap: Gap.inner, marginTop: 4 },
    codeRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
    qrBox: { padding: 12, borderRadius: 16, borderWidth: Rule, borderColor: p.border, backgroundColor: '#FFFFFF' },
    codeSide: { flex: 1, gap: 10 },
    codeLabel: { ...Type.small, color: p.muted },
    code: { ...Type.title, color: p.textStrong },
    outlineBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: p.accent },
    outlineBtnText: { ...Type.label, color: p.accent },
    solidBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 44, borderRadius: 22, backgroundColor: p.accent },
    solidBtnText: { ...Type.label, color: p.onAccent },
    sectionLine: { ...Type.small, color: p.muted },
    permList: { marginTop: Gap.inner, borderTopWidth: Rule, borderTopColor: p.border },
    permRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16, borderBottomWidth: Rule, borderBottomColor: p.border },
    permIcon: { width: 28, alignItems: 'center' },
    permText: { flex: 1, gap: 2 },
    permRowTitle: { ...Type.bodyStrong, color: p.textStrong },
    permRowBody: { ...Type.small, color: p.muted },
    // Log out: an outline in the danger colour, not a pink slab.
    logout: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 56, borderRadius: 28, borderWidth: 1, borderColor: p.red },
    logoutText: { ...Type.bodyStrong, color: p.red },
    error: { ...Type.small, color: p.red },
    dangerTitle: { ...Type.title, color: p.red },
    dangerBody: { ...Type.small, color: p.muted },
    dangerBtn: { height: 48, borderRadius: 24, backgroundColor: p.red, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
    dangerBtnText: { ...Type.bodyStrong, color: '#FFFFFF' },
  });
}
