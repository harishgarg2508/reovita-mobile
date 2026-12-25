import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isApiError } from '@shared/api';
import { API_URL } from '@shared/config/environment';
import { useEventStream, useScrollToTopOnFocus } from '@shared/lib';

// The subject has this long to answer (the server's decision window, plus a short margin).
const DECISION_WAIT_MS = 62_000;
import { usePalette, type Palette } from '@shared/ui/theme';
import { ScoreTrendBadge, scoreZone, type ScoreTrend } from '@entities/score';

import { QrScanOverlay } from './qr-scan-overlay';
import { ReportAnalysisSection } from './report-analysis-section';
import { useSummaryLists } from '../model/use-summary-lists';

import { fetchAccessStatus, fetchAccessSummary, openAccessFile, requestAccess, type AccessFile, type AccessSummary } from '../model/access-api';

type Phase =
  | { kind: 'code' }
  | { kind: 'scanning' }
  | { kind: 'waiting'; id: string }
  | { kind: 'summary'; summary: AccessSummary; requestId: string }
  | { kind: 'message'; text: string }
  | { kind: 'denied' };

// Scan a subject's QR code. Opens directly into the camera, with a button to enter a code instead.
type ScanParams = { qr?: string; code?: string };

function phaseFromParams(params: ScanParams): Phase {
  if (params.code === 'true') return { kind: 'code' };
  return { kind: 'scanning' };
}

export function ScanScreen() {
  // Back at the top each time the screen is opened again.
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  useScrollToTopOnFocus(scrollRef);
  const p = usePalette();
  const styles = useMemo(() => makeStyles(p), [p]);
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();
  const params = useLocalSearchParams<ScanParams>();
  const [phase, setPhase] = useState<Phase>(() => phaseFromParams(params));
  // The code the camera has found, while the lock and scatter animation plays and before access is asked for.
  const [captured, setCaptured] = useState<string | null>(null);
  // The summary comes with the first 10 entries of each list. The next 10 are fetched from the server when the viewer asks.
  const lists = useSummaryLists(phase.kind === 'summary' ? phase.requestId : null, phase.kind === 'summary' ? phase.summary : null);
  // Follow the URL: a change to ?qr or ?code switches the screen. It is applied while rendering, not in an effect.
  const urlKey = `${params.qr ?? ''}|${params.code ?? ''}`;
  const [seenUrlKey, setSeenUrlKey] = useState(urlKey);
  if (seenUrlKey !== urlKey) {
    setSeenUrlKey(urlKey);
    setPhase(phaseFromParams(params));
  }
  // Back to the camera scanner: clears ?code so the address shows /scan again.
  const resetToScan = () => {
    setPhase({ kind: 'scanning' });
    router.setParams({ qr: undefined, code: undefined });
  };
  const openCodeInput = () => {
    setPhase({ kind: 'code' });
    router.setParams({ code: 'true', qr: undefined });
  };
  const toDashboard = () => router.replace('/(app)/(tabs)/dashboard');
  const onHeaderBack = () => (phase.kind === 'scanning' ? toDashboard() : resetToScan());

  // The camera runs only while this screen is in focus. Leaving the screen (even when it stays mounted under another route) unmounts the camera, so it is released.
  const [cameraLive, setCameraLive] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setCameraLive(true);
      return () => setCameraLive(false);
    }, []),
  );

  // Opens one medical history file of the approved subject. Shows an alert if the download fails.
  async function viewFile(requestId: string, file: AccessFile) {
    try {
      await openAccessFile(requestId, file);
    } catch {
      Alert.alert('Could not open this file', 'Check your connection and try again.');
    }
  }
  const [typedCode, setTypedCode] = useState('');
  // An error for the typed code, shown under the field so the user can correct it.
  const [codeError, setCodeError] = useState<string | null>(null);
  // Opening the code screen always starts empty: when ?code=true is set again, the typed code and its error are cleared, while rendering.
  const codeOpen = params.code === 'true';
  const [wasCodeOpen, setWasCodeOpen] = useState(codeOpen);
  if (wasCodeOpen !== codeOpen) {
    setWasCodeOpen(codeOpen);
    if (codeOpen) {
      setTypedCode('');
      setCodeError(null);
    }
  }
  // True while the access request for a typed code is being sent, so the button shows a loader.
  const [asking, setAsking] = useState(false);
  const busy = useRef(false);

  // While waiting, check the answer every 2 seconds.
  useEffect(() => {
    // The answer arrives on the viewer stream (below). This one check covers an answer given before the stream connected,
    // and the request's time limit ends the wait if nobody answers.
    if (phase.kind !== 'waiting') return;
    const id = phase.id;
    let cancelled = false;
    // The stream is the fast path. Some networks and proxies hold stream data back, so the status is also asked for every 2 seconds.
    const check = () =>
      fetchAccessStatus(id)
        .then(({ status }) => {
          if (!cancelled && status !== 'pending') void applyStatus(id, status);
        })
        .catch(() => undefined);
    void check();
    const poll = setInterval(() => void check(), 2000);
    const expiry = setTimeout(() => {
      if (!cancelled) void applyStatus(id, 'expired');
    }, DECISION_WAIT_MS);
    return () => {
      cancelled = true;
      clearInterval(poll);
      clearTimeout(expiry);
    };
  }, [phase]);

  // Turns a final status for the request being waited on into the next screen.
  async function applyStatus(id: string, status: 'approved' | 'denied' | 'expired') {
    if (status === 'approved') {
      try {
        const summary = await fetchAccessSummary(id);
        setPhase({ kind: 'summary', summary, requestId: id });
      } catch {
        setPhase({ kind: 'message', text: 'Could not load the summary. Try again.' });
      }
    } else if (status === 'denied') {
      setPhase({ kind: 'denied' });
    } else if (status === 'expired') {
      setPhase({ kind: 'message', text: 'No answer in time. Scan again to ask once more.' });
    }
  }

  // The viewer's live stream: the subject's answer is pushed here as soon as it is given.
  useEventStream<{ id: string; status: 'approved' | 'denied' }>(
    phase.kind === 'waiting' ? `${API_URL}/v1/access-requests/viewer-stream` : null,
    'decision',
    (decision) => {
      if (phase.kind === 'waiting' && phase.id === decision.id) void applyStatus(decision.id, decision.status);
    },
  );

  async function onScanned(data: string, source: 'qr' | 'code' = 'qr') {
    if (busy.current) return;
    busy.current = true;
    setCodeError(null);
    try {
      const { id } = await requestAccess(data.trim());
      setPhase({ kind: 'waiting', id });
    } catch (err) {
      const text = isApiError(err, 'own_code')
        ? 'This is your own code. Ask someone else to scan it.'
        : isApiError(err, 'subject_not_found')
        ? 'No subject has this code. Check the code and try again.'
        : 'Could not send the request. Try again.';
      if (source === 'code') {
        // Stay on the code screen so the user can correct the code.
        setCodeError(text);
      } else {
        setPhase({ kind: 'message', text });
      }
    } finally {
      busy.current = false;
    }
  }

  const header = (
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onHeaderBack} hitSlop={8}>
        <Ionicons name="chevron-back" size={26} color={p.text} />
      </Pressable>
      <Text style={styles.title}>Scan a code</Text>
    </View>
  );

  if (phase.kind === 'code') {
    const trimmed = typedCode.trim();
    // Shared by the button and the keyboard's Enter key. Does nothing while a request is running or the field is empty.
    const submitCode = async () => {
      if (trimmed.length === 0 || asking) return;
      setAsking(true);
      try {
        await onScanned(trimmed, 'code');
      } finally {
        setAsking(false);
      }
    };
    return (
      <ScrollView
        style={styles.scroll}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.codeContainer, { paddingTop: Math.max(insets.top, 20) + 8, paddingBottom: insets.bottom + 24 }]}>
        <View style={styles.topRow}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back to scanner" onPress={resetToScan} style={styles.backCircle}>
            <Ionicons name="chevron-back" size={22} color={p.textStrong} />
          </Pressable>
          <Text style={styles.brand}>Enter code</Text>
        </View>

        <View style={styles.codeHero}>
          <View style={styles.codeBadge}>
            <Ionicons name="keypad-outline" size={26} color={p.accent} />
          </View>
          <Text style={styles.codeTitle}>Enter subject code</Text>
          <Text style={styles.codeSub}>Type the 10-character code shown on their profile, such as VT-1234-AB.</Text>
        </View>

        <View style={styles.codeForm}>
          <View style={styles.codeInputWrap}>
            <TextInput
              value={typedCode}
              onChangeText={setTypedCode}
              autoCapitalize="characters"
              autoCorrect={false}
              autoFocus
              // A code is always VT-NNNN-XX: 10 characters.
              maxLength={10}
              placeholder="VT-1234-AB"
              placeholderTextColor={p.muted}
              returnKeyType="send"
              onSubmitEditing={submitCode}
              blurOnSubmit
              style={styles.bigCodeInput}
            />
            {typedCode.length > 0 ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Clear code" onPress={() => setTypedCode('')} hitSlop={8} style={styles.clearBtn}>
                <Ionicons name="close" size={16} color={p.accent} />
              </Pressable>
            ) : null}
          </View>

          {codeError ? <Text style={styles.codeErrorText}>{codeError}</Text> : null}

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ busy: asking, disabled: trimmed.length === 0 || asking }}
            disabled={trimmed.length === 0 || asking}
            onPress={submitCode}
            style={({ pressed }) => [styles.codeSubmitBtn, pressed && { opacity: 0.86 }, (trimmed.length === 0 || asking) && styles.disabled]}>
            {asking ? <ActivityIndicator color={p.onAccent} /> : <Ionicons name="lock-open-outline" size={20} color={p.onAccent} />}
            <Text style={styles.codeSubmitText}>{asking ? 'Asking...' : 'Ask for access'}</Text>
          </Pressable>

          <Pressable accessibilityRole="button" onPress={resetToScan} style={({ pressed }) => [styles.switchBtn, pressed && { opacity: 0.8 }]}>
            <Ionicons name="qr-code-outline" size={18} color={p.accent} />
            <Text style={styles.switchBtnText}>Scan QR code instead</Text>
          </Pressable>
        </View>
      </ScrollView>
    );
  }

  if (phase.kind === 'summary') {
    const sum = phase.summary;
    const score = sum.score?.total ?? null;
    const alerts = buildAlerts(sum);
    const bp = sum.vitals.bp;
    const weight = sum.vitals.weight;
    const conditions = (sum.conditions ?? []).length ? (sum.conditions ?? []).map(conditionLabel) : ['None recorded'];
    return (
      <ScrollView style={styles.scroll} contentContainerStyle={[styles.summaryContent, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }]}>
        {header}
        <View style={styles.profileRow}>
          <View style={styles.avatar}>
            <Ionicons name="person" size={30} color={p.accent} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.codeLine}>{sum.codename}</Text>
            <Text style={styles.metaText}>
              {[sum.age !== null ? `${sum.age} years` : null, sum.sex ? capitalize(sum.sex) : null, sum.bmi !== null ? `BMI ${sum.bmi}` : null]
                .filter(Boolean)
                .join(' · ') || 'Profile not filled yet'}
            </Text>
          </View>
        </View>

        <ScoreSection sum={sum} score={score} history={lists.items('score_history')} hasMore={lists.hasMore('score_history')} loading={lists.loading === 'score_history'} onMore={() => void lists.loadMore('score_history')} p={p} styles={styles} />

        {/* The results of each report, just above the lab reports they summarise. */}
        <View style={styles.boxFull}>
          <Text style={styles.boxTitle}>Report results</Text>
          {lists.items<AccessSummary['timeline'][number]>('timeline').map((t, i) => (
            <View key={`${t.date}-${i}`} style={styles.timelineRow}>
              <Text style={styles.timelineDate}>{formatShortDate(t.date)}</Text>
              <Text style={styles.timelineText}>
                {t.flagged > 0 ? `${t.flagged} result${t.flagged === 1 ? '' : 's'} outside range` : 'All results in range'}
              </Text>
            </View>
          ))}
          <LoadMore visible={lists.hasMore('timeline')} loading={lists.loading === 'timeline'} onPress={() => void lists.loadMore('timeline')} p={p} styles={styles} />
        </View>

        <ReportAnalysisSection requestId={phase.requestId} reports={lists.items('reports')} hasMore={lists.hasMore('reports')} loading={lists.loading === 'reports'} onMore={() => void lists.loadMore('reports')} />

        {alerts.length > 0 ? (
          <View style={styles.alertCard}>
            <Text style={styles.alertHead}>Health Alerts</Text>
            {alerts.map((a) => (
              <View key={a.title} style={styles.alertRow}>
                <Text style={styles.alertTitle}>{a.title}</Text>
                <Text style={styles.alertBody}>{a.body}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.twoCol}>
          <View style={styles.box}>
            <Text style={styles.boxTitle}>Lifestyle</Text>
            <LifestyleRow label="Exercise" value={capitalize(sum.lifestyle?.exercise)} styles={styles} />
            <LifestyleRow label="Stress" value={sum.lifestyle?.stress != null ? `${sum.lifestyle.stress} / 5` : '-'} styles={styles} />
            <LifestyleRow label="Sleep" value={sum.lifestyle?.sleep != null ? `${sum.lifestyle.sleep} hours` : '-'} styles={styles} />
          </View>
          <View style={styles.box}>
            <Text style={styles.boxTitle}>Medical conditions</Text>
            <View style={styles.chipWrap}>
              {conditions.map((c) => (
                <View key={c} style={styles.chip}>
                  <Text style={styles.chipText}>{c}</Text>
                </View>
              ))}
            </View>
            {sum.conditions_other ? <Text style={styles.otherText}>Other: {sum.conditions_other}</Text> : null}
          </View>
        </View>

        <View style={styles.boxFull}>
          <Text style={styles.boxTitle}>Latest vitals</Text>
          <LifestyleRow label="Weight" value={weight ? `${weight.kg} kg` : '-'} styles={styles} />
          <LifestyleRow label="Blood pressure" value={bp ? `${bp.sys} / ${bp.dia} mmHg` : '-'} styles={styles} />
        </View>

        <View style={styles.boxFull}>
          <Text style={styles.boxTitle}>Family history</Text>
          {lists.items<{ relation: string; condition: string }>('family_history').length === 0 ? (
            <Text style={styles.alertBody}>No family history recorded.</Text>
          ) : (
            lists.items<{ relation: string; condition: string }>('family_history').map((f, i) => (
              <LifestyleRow
                key={`${f.relation}-${f.condition}-${i}`}
                label={RELATION_LABEL[f.relation] ?? capitalize(f.relation)}
                value={FAMILY_LABEL[f.condition] ?? capitalize(f.condition)}
                styles={styles}
              />
            ))
          )}
          <LoadMore visible={lists.hasMore('family_history')} loading={lists.loading === 'family_history'} onPress={() => void lists.loadMore('family_history')} p={p} styles={styles} />
        </View>

        <View style={styles.boxFull}>
          <Text style={styles.boxTitle}>Medications</Text>
          {lists.items<NonNullable<AccessSummary['medications']>[number]>('medications').length === 0 ? (
            <Text style={styles.alertBody}>No medications recorded.</Text>
          ) : (
            lists.items<NonNullable<AccessSummary['medications']>[number]>('medications').map((m, i) => (
              <LifestyleRow key={`${m.name ?? 'medicine'}-${i}`} label={m.name ?? 'Medicine'} value={[m.dose, (m.schedule_times ?? []).join(', ')].filter(Boolean).join(' · ') || '-'} styles={styles} />
            ))
          )}
          <LoadMore visible={lists.hasMore('medications')} loading={lists.loading === 'medications'} onPress={() => void lists.loadMore('medications')} p={p} styles={styles} />
        </View>

        <View style={styles.boxFull}>
          <Text style={styles.boxTitle}>Medical history</Text>
          {lists.items<AccessSummary['medical_history'][number]>('medical_history').length === 0 ? (
            <Text style={styles.alertBody}>No medical history entries yet.</Text>
          ) : (
            lists.items<AccessSummary['medical_history'][number]>('medical_history').map((h) => (
              // Each entry is its own card: the date, the title, then the medicines and files of that entry.
              <View key={h.id} style={styles.historyEntry}>
                <Text style={styles.entryDate}>
                  {formatShortDate(h.occurred_on)}
                  {h.occurred_time ? ` · ${h.occurred_time}` : ''}
                </Text>
                <Text style={styles.historyTitle}>{h.title}</Text>
                {(h.medicines ?? []).length > 0 ? (
                  <Text style={styles.alertBody}>
                    {(h.medicines ?? []).map((m) => (m.dose ? `${m.name} (${m.dose})` : m.name)).join(', ')}
                  </Text>
                ) : null}
                {(h.files ?? []).map((file: AccessFile) => (
                  <View key={file.id} style={styles.summaryFile}>
                    <Ionicons name={file.kind === 'report' ? 'document-text-outline' : 'medkit-outline'} size={16} color={p.accent} />
                    <View style={styles.flex}>
                      <Text style={styles.alertTitle} numberOfLines={1}>
                        {file.name}
                      </Text>
                      <Text style={styles.alertBody}>{file.kind === 'report' ? 'Report' : 'Prescription'}</Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`View ${file.name}`}
                      onPress={() => void viewFile(phase.requestId, file)}
                      hitSlop={8}>
                      <Ionicons name="eye-outline" size={18} color={p.accent} />
                    </Pressable>
                  </View>
                ))}
              </View>
            ))
          )}
          <LoadMore visible={lists.hasMore('medical_history')} loading={lists.loading === 'medical_history'} onPress={() => void lists.loadMore('medical_history')} p={p} styles={styles} />
        </View>

        <Pressable accessibilityRole="button" onPress={resetToScan} style={styles.primaryBtn}>
          <Text style={styles.primaryText}>Scan Another</Text>
        </Pressable>
      </ScrollView>
    );
  }

  if (phase.kind === 'waiting') {
    return (
      <ScrollView style={styles.scroll} stickyHeaderIndices={[0]} contentContainerStyle={[styles.container, { paddingTop: 0, paddingBottom: insets.bottom + 24 }]}>
        <View style={[styles.topRow, { backgroundColor: p.bg, paddingTop: insets.top + 12 }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onHeaderBack} style={styles.backCircle}>
            <Ionicons name="chevron-back" size={22} color={p.accent} />
          </Pressable>
          <Text style={styles.brand}>Reovita</Text>
        </View>
        <View style={styles.hero}>
          <View style={styles.heroCircle}>
            <ActivityIndicator color={p.accent} size="large" />
          </View>
        </View>
        <Text style={styles.heroTitle}>Waiting for approval</Text>
        <Text style={styles.heroSub}>The subject is reviewing your request. This usually takes a few seconds.</Text>
      </ScrollView>
    );
  }

  if (phase.kind === 'message' || phase.kind === 'denied') {
    const denied = phase.kind === 'denied';
    return (
      <ScrollView style={styles.scroll} stickyHeaderIndices={[0]} contentContainerStyle={[styles.container, { paddingTop: 0, paddingBottom: insets.bottom + 24 }]}>
        <View style={[styles.topRow, { backgroundColor: p.bg, paddingTop: insets.top + 12 }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onHeaderBack} style={styles.backCircle}>
            <Ionicons name="chevron-back" size={22} color={p.accent} />
          </Pressable>
          <Text style={styles.brand}>Reovita</Text>
        </View>
        <View style={styles.hero}>
          <View style={styles.heroCircle}>
            <Ionicons name={denied ? 'ban-outline' : 'close-circle-outline'} size={56} color={p.red} />
          </View>
        </View>
        <Text style={styles.heroTitle}>{denied ? 'Access denied' : 'Request ended'}</Text>
        <Text style={styles.heroSub}>{denied ? 'The subject denied this request. Scan their code again to ask once more.' : phase.text}</Text>
        <Pressable accessibilityRole="button" onPress={resetToScan} style={styles.fitBtn}>
          <Ionicons name="refresh-outline" size={22} color="#FFFFFF" />
          <Text style={styles.fitBtnText} numberOfLines={1}>Scan again</Text>
        </Pressable>
      </ScrollView>
    );
  }

  // Scanning: ask for camera permission first. If the user has said no for good, the system will not ask again, so the button
  // opens the app's settings instead.
  if (!permission?.granted) {
    const blocked = permission !== null && permission.canAskAgain === false;
    return (
      <ScrollView style={styles.scroll} contentContainerStyle={[styles.container, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }]}>
        {header}
        <View style={styles.permCard}>
          <View style={styles.permIconRing}>
            <View style={styles.permIcon}>
              <Ionicons name="qr-code-outline" size={44} color={p.accent} />
            </View>
            <View style={styles.permBadge}>
              <Ionicons name="camera" size={15} color="#FFFFFF" />
            </View>
          </View>
          <Text style={styles.permTitle}>{blocked ? 'Camera access is turned off' : 'Allow camera access'}</Text>
          <Text style={styles.permText}>{blocked ? 'Turn the camera on for Reovita in your settings to scan a code.' : 'Reovita uses the camera to read a code. That is all it is used for.'}</Text>
          <View style={styles.permPoints}>
            <View style={styles.permPoint}>
              <Ionicons name="eye-off-outline" size={18} color={p.accent} />
              <Text style={styles.permPointText}>Nothing is recorded, photographed or saved.</Text>
            </View>
            <View style={styles.permPoint}>
              <Ionicons name="time-outline" size={18} color={p.accent} />
              <Text style={styles.permPointText}>The camera is on only while this screen is open.</Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => (blocked ? void Linking.openSettings() : void requestPermission())}
            style={styles.permPrimary}>
            <Ionicons name={blocked ? "settings-outline" : "camera-outline"} size={18} color="#FFFFFF" />
            <Text style={styles.primaryText}>{blocked ? 'Open settings' : 'Allow camera'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={openCodeInput} style={styles.permSecondary}>
            <Ionicons name="keypad-outline" size={17} color="#1F6F3F" />
            <Text style={styles.permSecondaryText}>Enter code instead</Text>
          </Pressable>
        </View>
      </ScrollView>
    );
  }

  return (
    <View style={styles.cameraScreen}>
      {cameraLive ? (
        <CameraView
          facing="back"
          style={StyleSheet.absoluteFill}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          // The first code found is held: the overlay locks on it and scatters, and only then is access asked for.
          onBarcodeScanned={({ data }) => {
            if (captured === null && !busy.current) setCaptured(data);
          }}
        />
      ) : null}
      <QrScanOverlay
        locked={captured !== null}
        onFinished={() => {
          const data = captured;
          setCaptured(null);
          if (data !== null) void onScanned(data);
        }}
      />
      <View style={[styles.cameraTopBar, { paddingTop: Math.max(insets.top, 20) + 8 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={toDashboard} style={styles.cameraBackBtn}>
          <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
        </Pressable>
        <Text style={styles.cameraTitle}>Scan QR code</Text>
        <View style={styles.cameraTopSpacer} />
      </View>
      <View style={[styles.cameraBottomBar, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
        <Text style={styles.cameraHint}>Point the camera at the QR code on the subject&apos;s phone</Text>
        <Pressable
          accessibilityRole="button"
          onPress={openCodeInput}
          style={({ pressed }) => [styles.enterCodeBtn, pressed && { opacity: 0.85 }]}>
          <Ionicons name="keypad-outline" size={19} color="#FFFFFF" />
          <Text style={styles.enterCodeBtnText}>Enter code instead</Text>
        </Pressable>
      </View>
    </View>
  );
}

// The score in words, from the same three bands as the rest of the app (Normal, Watch, Critical). No numbers are shown.
function scoreLabel(score: number | null): string {
  if (score === null) return 'Not calculated yet';
  const word = scoreZone(score).word;
  return word === 'Normal' ? 'Healthy range' : word === 'Watch' ? 'Worth watching' : 'Needs attention';
}

// The one-word status shown inside the ring instead of the number.
function scoreShortLabel(score: number | null): string {
  return score === null ? '-' : scoreZone(score).word;
}

function scoreColorFor(score: number | null): string {
  return score === null ? '#655F74' : scoreZone(score).color;
}

function capitalize(value: string | null | undefined): string {
  if (!value) return '-';
  const text = value.replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// Family history condition and relation labels, as the onboarding form shows them.
const FAMILY_LABEL: Record<string, string> = {
  diabetes: 'Diabetes',
  cvd: 'Heart disease',
  cancer: 'Cancer',
  thyroid: 'Thyroid',
  kidney: 'Kidney disease',
};
const RELATION_LABEL: Record<string, string> = { father: 'Father', mother: 'Mother', sibling: 'Sibling(s)', wife: 'Wife' };

function conditionLabel(tag: string): string {
  const labels: Record<string, string> = {
    diabetes: 'Diabetes',
    hypertension: 'Hypertension',
    thyroid: 'Thyroid',
    cvd: 'Heart disease',
    ckd: 'Kidney disease',
    other: 'Other',
  };
  return labels[tag] ?? capitalize(tag);
}

function formatShortDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00`);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

// Plausibility checks on the latest vitals. A reading that fails them is flagged for review, not rejected.
function buildAlerts(sum: AccessSummary): { title: string; body: string }[] {
  const alerts: { title: string; body: string }[] = [];
  const bp = sum.vitals.bp;
  if (bp && (bp.sys >= 180 || bp.sys < 90 || bp.dia >= 120 || bp.dia < 60)) {
    alerts.push({
      title: 'Blood pressure reading needs verification',
      body: `Latest recorded values are ${bp.sys} systolic and ${bp.dia} diastolic. These are unusual and may indicate an incorrect entry.`,
    });
  }
  const weights = (sum.vitals.readings ?? []).filter((r) => r.type === 'weight_kg').map((r) => r.value);
  if (weights.length >= 2) {
    const spread = Math.max(...weights) - Math.min(...weights);
    if (spread > 5) {
      alerts.push({
        title: 'Weight discrepancy',
        body: `Recent weight readings differ by ${Math.round(spread * 10) / 10} kg. The latest entry may need review.`,
      });
    }
  }
  return alerts;
}

// "Load more" for a list sent 10 at a time. It is only there while the server has another page, and it fetches that page.
function LoadMore({ visible, loading, onPress, p, styles }: { visible: boolean; loading: boolean; onPress: () => void; p: Palette; styles: Styles }) {
  if (!visible) return null;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={loading} style={styles.historyMore}>
      {loading ? <ActivityIndicator size="small" color={p.accent} /> : <Text style={styles.historyMoreText}>Show more</Text>}
      {loading ? null : <Ionicons name="chevron-down" size={14} color={p.accent} />}
    </Pressable>
  );
}

// The score card with an info icon that says how the score is calculated, the three parts, and the history of the score.
function ScoreSection({ sum, score, history, hasMore, loading, onMore, p, styles }: { sum: AccessSummary; score: number | null; history: { total: number; trend: string; created_at: string }[]; hasMore: boolean; loading: boolean; onMore: () => void; p: Palette; styles: Styles }) {
  const [infoOpen, setInfoOpen] = useState(false);
  return (
    <>
      <View style={styles.scoreCard}>
        <ScoreDial score={score} p={p} />
        <View style={styles.flex}>
          <View style={styles.scoreTitleRow}>
            <Text style={styles.scoreTitle}>Overall Health Score</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="How is the score calculated" accessibilityState={{ expanded: infoOpen }} onPress={() => setInfoOpen((v) => !v)} hitSlop={8}>
              <Ionicons name={infoOpen ? 'information-circle' : 'information-circle-outline'} size={20} color={infoOpen ? p.accent : p.muted} />
            </Pressable>
          </View>
          <Text style={[styles.scoreBadge, { color: scoreColorFor(score) }]}>{scoreLabel(score)}</Text>
        </View>
      </View>

      {infoOpen ? (
        <View style={styles.infoCard}>
          <Text style={styles.infoTitle}>How the score is calculated</Text>
          <Text style={styles.infoText}>The score is built from up to three parts: lifestyle, medical conditions and lab reports. A part counts once its information has been added.</Text>
          <Text style={styles.infoText}>It is shown as Normal, Watch or Critical. Lifestyle and conditions lower it for factors such as smoking, little exercise, high stress or short sleep, and for each condition. Lab results count by how far they are from their range, and older results count less.</Text>
          <Text style={styles.infoText}>The weighting is provisional and is being reviewed by a clinician. It is not a diagnosis.</Text>
        </View>
      ) : null}

      <View style={styles.partsRow}>
        <PartTile label="Lifestyle" value={sum.score?.parts?.lifestyle ?? null} styles={styles} />
        <PartTile label="Conditions" value={sum.score?.parts?.conditions ?? null} styles={styles} />
        <PartTile label="Reports" value={sum.score?.parts?.reports ?? null} styles={styles} />
      </View>

      {history.length > 0 ? (
        <View style={styles.boxFull}>
          <Text style={styles.boxTitle}>Score history</Text>
          {/* Oldest on the left, newest on the right: one dot per saved score, in the colour of its band. */}
          <View style={styles.historyStrip} accessibilityLabel="Score history, oldest to newest">
            {[...history].reverse().map((entry, i) => (
              <View key={`${entry.created_at}-${i}`} style={[styles.historyDot, { backgroundColor: scoreColorFor(entry.total) }]} />
            ))}
          </View>
          {history.map((entry, i) => (
            <View key={`${entry.created_at}-${i}`} style={styles.historyRow}>
              <Text style={styles.historyDate}>{new Date(entry.created_at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</Text>
              <ScoreTrendBadge trend={entry.trend as ScoreTrend} />
              <Text style={[styles.historyWord, { color: scoreColorFor(entry.total) }]}>{scoreShortLabel(entry.total)}</Text>
            </View>
          ))}
          <LoadMore visible={hasMore} loading={loading} onPress={onMore} p={p} styles={styles} />
        </View>
      ) : null}
    </>
  );
}

function ScoreDial({ score, p }: { score: number | null; p: Palette }) {
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const fraction = score === null ? 0 : Math.max(0, Math.min(100, score)) / 100;
  return (
    <View style={{ width: 104, height: 104, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={104} height={104} viewBox="0 0 104 104">
        <Circle cx="52" cy="52" r={radius} stroke={p.border} strokeWidth={9} fill="none" />
        <Circle
          cx="52"
          cy="52"
          r={radius}
          stroke={scoreColorFor(score)}
          strokeWidth={9}
          fill="none"
          strokeLinecap="round"
          transform="rotate(-90 52 52)"
          strokeDasharray={`${circumference * fraction} ${circumference}`}
        />
      </Svg>
      <Text style={{ position: 'absolute', fontSize: 14, fontFamily: 'Poppins_600SemiBold', color: scoreColorFor(score) }}>{scoreShortLabel(score)}</Text>
    </View>
  );
}

function PartTile({ label, value, styles }: { label: string; value: number | null; styles: Styles }) {
  return (
    <View style={styles.partTile}>
      <Text style={[styles.partValue, { color: scoreColorFor(value) }]}>{scoreShortLabel(value)}</Text>
      <Text style={styles.partLabel}>{label}</Text>
    </View>
  );
}

function LifestyleRow({ label, value, styles }: { label: string; value: string; styles: Styles }) {
  return (
    <View style={styles.lifestyleRow}>
      <Text style={styles.lifestyleLabel}>{label}</Text>
      <Text style={styles.lifestyleValue}>{value}</Text>
    </View>
  );
}

type Styles = ReturnType<typeof makeStyles>;

function makeStyles(p: Palette) {
  return StyleSheet.create({
    scroll: { flex: 1, backgroundColor: p.bg },
    container: { flex: 1, backgroundColor: p.bg, paddingHorizontal: 20, gap: 14, paddingBottom: 24 },
    center: { alignItems: 'center', justifyContent: 'center' },
    header: { flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'stretch' },
    title: { fontSize: 24, fontFamily: 'Poppins_600SemiBold', color: p.textStrong },
    body: { fontSize: 14, lineHeight: 20, color: p.muted, textAlign: 'center' },
    metaText: { fontSize: 14, lineHeight: 20, color: p.muted, textAlign: 'left' },
    label: { fontSize: 12.5, color: p.muted, marginTop: 8 },
    cardTitle: { fontSize: 18, fontFamily: 'Poppins_600SemiBold', color: p.textStrong },
    card: { backgroundColor: p.card, borderRadius: 22, borderWidth: 1, borderColor: p.border, padding: 18, gap: 4 },
    cameraBox: { flex: 1, borderRadius: 22, overflow: 'hidden', backgroundColor: '#000' },
    permCard: { alignItems: 'center', gap: 14, padding: 24, borderRadius: 26, backgroundColor: p.card, borderWidth: 1, borderColor: p.border, marginTop: 8 },
    permIconRing: { width: 112, height: 112, borderRadius: 56, backgroundColor: p.accentSoft, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
    permIcon: { width: 84, height: 84, borderRadius: 42, backgroundColor: p.card, alignItems: 'center', justifyContent: 'center' },
    permBadge: { position: 'absolute', right: 4, bottom: 6, width: 34, height: 34, borderRadius: 17, backgroundColor: p.accent, borderWidth: 3, borderColor: p.card, alignItems: 'center', justifyContent: 'center' },
    permTitle: { fontSize: 20, fontFamily: 'Poppins_600SemiBold', color: p.textStrong, textAlign: 'center' },
    permText: { fontSize: 13.5, lineHeight: 20, color: p.muted, textAlign: 'center' },
    permPoints: { alignSelf: 'stretch', gap: 10, padding: 14, borderRadius: 16, backgroundColor: p.surface },
    permPoint: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    permPointText: { flex: 1, fontSize: 12.5, lineHeight: 18, color: p.text },
    permPrimary: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 50, borderRadius: 16, backgroundColor: '#1F6F3F' },
    permSecondary: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 46, borderRadius: 16, borderWidth: 1, borderColor: '#1F6F3F' },
    permSecondaryText: { fontSize: 14, fontFamily: 'Poppins_600SemiBold', color: '#1F6F3F' },
    primaryBtn: { height: 48, borderRadius: 999, backgroundColor: p.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
    primaryText: { fontSize: 15, fontFamily: 'Poppins_600SemiBold', color: '#FFFFFF' },
    fitBtn: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, height: 52, borderRadius: 26, paddingHorizontal: 28, backgroundColor: '#1F6F3F' },
    fitBtnText: { fontSize: 16, fontFamily: 'Poppins_600SemiBold', color: '#FFFFFF', flexShrink: 0 },
    secondaryBtn: { height: 48, borderRadius: 16, borderWidth: 1.5, borderColor: p.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
    secondaryText: { fontSize: 15, fontFamily: 'Poppins_600SemiBold', color: p.accent },
    codeInput: { alignSelf: 'stretch', height: 52, borderRadius: 16, borderWidth: 1, borderColor: p.border, backgroundColor: p.card, paddingHorizontal: 16, fontSize: 18, color: p.textStrong, letterSpacing: 1 },
    disabled: { opacity: 0.5 },
    flex: { flex: 1 },
    summaryContent: { paddingHorizontal: 20, gap: 14 },
    profileRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    avatar: { width: 60, height: 60, borderRadius: 30, backgroundColor: p.accentSoft, alignItems: 'center', justifyContent: 'center' },
    codeLine: { fontSize: 20, fontFamily: 'Poppins_600SemiBold', color: p.textStrong },
    scoreCard: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16, borderRadius: 22, backgroundColor: p.card, borderWidth: 1, borderColor: p.border },
    scoreTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    infoCard: { gap: 6, padding: 14, borderRadius: 16, backgroundColor: p.card, borderWidth: 1, borderColor: p.border },
    infoTitle: { fontSize: 13.5, fontFamily: 'Poppins_600SemiBold', color: p.textStrong },
    infoText: { fontSize: 12.5, lineHeight: 18, color: p.muted },
    historyStrip: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', paddingVertical: 4 },
    historyDot: { width: 14, height: 14, borderRadius: 7 },
    historyRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border },
    historyDate: { flex: 1, fontSize: 12.5, color: p.muted },
    historyWord: { fontSize: 13, fontFamily: 'Poppins_600SemiBold', minWidth: 64, textAlign: 'right' },
    historyMore: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingTop: 6 },
    historyMoreText: { fontSize: 12.5, fontFamily: 'Poppins_600SemiBold', color: p.accent },
    scoreTitle: { fontSize: 15, fontFamily: 'Poppins_600SemiBold', color: p.textStrong },
    scoreBadge: { fontSize: 14, fontFamily: 'Poppins_600SemiBold', marginTop: 4 },
    partsRow: { flexDirection: 'row', gap: 10 },
    partTile: { flex: 1, padding: 12, borderRadius: 18, backgroundColor: p.card, borderWidth: 1, borderColor: p.border, alignItems: 'center', gap: 2 },
    partValue: { fontSize: 16, fontFamily: 'Poppins_600SemiBold', color: p.textStrong },
    partLabel: { fontSize: 12, color: p.muted },
    alertCard: { padding: 14, borderRadius: 18, backgroundColor: p.redSoft, borderWidth: 1, borderColor: '#F3B5BE', gap: 10 },
    alertHead: { fontSize: 15, fontFamily: 'Poppins_600SemiBold', color: p.red },
    alertRow: { gap: 2 },
    alertTitle: { fontSize: 13, fontFamily: 'Poppins_600SemiBold', color: p.textStrong },
    alertBody: { fontSize: 12.5, lineHeight: 18, color: p.muted },
    historyEntry: { gap: 6, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: p.border, backgroundColor: p.surface },
    summaryFile: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1, borderColor: p.border, backgroundColor: p.surface },
    twoCol: { flexDirection: 'row', gap: 10 },
    box: { flex: 1, padding: 14, borderRadius: 18, backgroundColor: p.card, borderWidth: 1, borderColor: p.border, gap: 8 },
    // Full-width cards: no flex, so their height follows their content and they never overlap the button below.
    boxFull: { padding: 14, borderRadius: 18, backgroundColor: p.card, borderWidth: 1, borderColor: p.border, gap: 8 },
    boxTitle: { fontSize: 14, fontFamily: 'Poppins_600SemiBold', color: p.textStrong },
    lifestyleRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
    lifestyleLabel: { fontSize: 12.5, color: p.muted },
    lifestyleValue: { fontSize: 12.5, fontFamily: 'Poppins_600SemiBold', color: p.textStrong },
    chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: p.accentSoft },
    chipText: { fontSize: 12, fontFamily: 'Poppins_600SemiBold', color: p.accent },
    otherText: { marginTop: 8, fontSize: 12, lineHeight: 18, color: p.text },
    timelineRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
    timelineDate: { fontSize: 12.5, fontFamily: 'Poppins_600SemiBold', color: p.textStrong },
    entryDate: { fontSize: 12, fontFamily: 'Poppins_600SemiBold', color: p.accent, textAlign: 'left' },
    historyTitle: { fontSize: 15, fontFamily: 'Poppins_600SemiBold', color: p.textStrong, textAlign: 'left' },
    timelineText: { fontSize: 12.5, color: p.muted, flexShrink: 1, textAlign: 'right' },
    codeErrorText: { fontSize: 13.5, fontFamily: 'Poppins_600SemiBold', color: p.red, textAlign: 'left' },
    codeContainer: { paddingHorizontal: 22, gap: 22, flexGrow: 1 },
    codeHero: { gap: 8, marginTop: 8 },
    codeBadge: { width: 56, height: 56, borderRadius: 18, backgroundColor: p.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
    codeTitle: { fontSize: 28, fontFamily: 'Poppins_600SemiBold', color: p.textStrong },
    codeSub: { fontSize: 14.5, lineHeight: 21, color: p.muted },
    codeForm: { gap: 14 },
    codeInputWrap: { position: 'relative', justifyContent: 'center' },
    clearBtn: { position: 'absolute', right: 14, width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: p.accentSoft },
    bigCodeInput: { height: 60, borderRadius: 18, borderWidth: 1.5, borderColor: p.accent, backgroundColor: p.card, paddingLeft: 20, paddingRight: 52, fontSize: 20, fontWeight: '700', color: p.textStrong, letterSpacing: 2, fontVariant: ['tabular-nums'] },
    codeSubmitBtn: { height: 54, borderRadius: 999, backgroundColor: p.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
    codeSubmitText: { fontSize: 16, fontFamily: 'Poppins_600SemiBold', color: p.onAccent },
    switchBtn: { height: 48, borderRadius: 16, borderWidth: 1, borderColor: p.border, backgroundColor: p.card, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
    switchBtnText: { fontSize: 14.5, fontFamily: 'Poppins_600SemiBold', color: p.accent },
    cameraScreen: { flex: 1, backgroundColor: '#000000' },
    cameraTopBar: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    cameraBackBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(15, 12, 24, 0.56)', borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.16)', alignItems: 'center', justifyContent: 'center' },
    cameraTitle: { fontSize: 17, fontFamily: 'Poppins_600SemiBold', color: '#FFFFFF' },
    cameraTopSpacer: { width: 42 },
    cameraBottomBar: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 22, gap: 12, alignItems: 'center' },
    cameraHint: { fontSize: 13.5, color: 'rgba(255, 255, 255, 0.85)', textAlign: 'center', backgroundColor: 'rgba(15, 12, 24, 0.52)', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999, overflow: 'hidden' },
    enterCodeBtn: { alignSelf: 'stretch', height: 54, borderRadius: 27, backgroundColor: 'rgba(15, 12, 24, 0.72)', borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.24)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
    enterCodeBtnText: { fontSize: 15.5, fontFamily: 'Poppins_600SemiBold', color: '#FFFFFF' },
    centerBlock: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 14 },
    codeSubmit: { alignSelf: 'stretch', justifyContent: 'center', paddingHorizontal: 0 },
    topRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    backCircle: { width: 42, height: 42, borderRadius: 21, backgroundColor: p.card, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: p.border },
    brand: { fontSize: 18, fontFamily: 'Poppins_600SemiBold', color: p.textStrong },
    hero: { alignItems: 'center', marginTop: 8 },
    heroCircle: { width: 200, height: 200, borderRadius: 100, backgroundColor: p.accentSoft, alignItems: 'center', justifyContent: 'center' },
    heroTitle: { fontSize: 30, fontFamily: 'Poppins_600SemiBold', color: p.textStrong, textAlign: 'center', marginTop: 12 },
    heroSub: { fontSize: 15, color: p.muted, textAlign: 'center', marginBottom: 8 },
    bigPrimary: { height: 62, borderRadius: 999, backgroundColor: p.accent, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, gap: 14 },
    bigPrimaryText: { flex: 1, fontSize: 17, fontFamily: 'Poppins_600SemiBold', color: '#FFFFFF' },
    bigSecondary: { height: 62, borderRadius: 31, borderWidth: 1.5, borderColor: p.accent, backgroundColor: p.card, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, gap: 14 },
    bigSecondaryText: { flex: 1, fontSize: 17, fontFamily: 'Poppins_600SemiBold', color: p.accent },
    tipCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 20, backgroundColor: p.accentSoft, marginTop: 8 },
    tipText: { flex: 1, fontSize: 13, lineHeight: 19, color: p.text },
  });
}
