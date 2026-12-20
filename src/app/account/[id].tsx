import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HeroSky } from '../../components/HeroSky';
import { GroupedSection, ListRow } from '../../components/ui/Grouped';
import { HeaderActions } from '../../components/ui/HeaderActions';
import { bladeColor } from '../../components/Windmill';
import { bladePosition, fitsWindmill } from '../../lib/blades';
import {
  calcAccountFinancials,
  countElapsedInstallments,
  diffInDays,
  parseISODate,
  todayKST,
} from '../../lib/calc';
import { notifyUndoable } from '../../lib/feedback';
import { formatDateFull, formatDday, formatPercent, formatWon } from '../../lib/format';
import { SPRING } from '../../lib/motion';
import { useAccounts } from '../../store/AccountsContext';
import { colors, radius, spacing } from '../../theme';
import { TAX_TYPE_LABELS } from '../../types/account';

/** iOS 내비게이션 바 높이 (투명 제목줄이라 그 아래부터 내용을 둔다) */
const NAV_BAR_HEIGHT = 52;
/** iOS 아래 툴바 높이: 마지막 행이 툴바에 가리지 않게 그만큼 더 스크롤한다 */
const TOOLBAR_HEIGHT = 64;
const IOS = Platform.OS === 'ios';

/**
 * 계좌 상세. 풍차 홈과 같은 하늘 위에 만기 수령액을 크게 두고, 정보는 그 위로 덮어 올라오는 시트에 둔다.
 * iOS는 해지 버튼을 아래 툴바(시스템 유리 재질)에 둔다.
 */
export default function AccountDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { accounts, settings, removeAccount, closeAccount, reopenAccount, restoreAccount } = useAccounts();
  const [busy, setBusy] = useState(false);
  const today = todayKST();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const topOffset = insets.top + NAV_BAR_HEIGHT;
  const [heroHeight, setHeroHeight] = useState(0);

  // 스크롤하면 하늘 위 숫자는 절반 속도로 올라가며 흐려지고, 시트가 그 위를 덮는다 (홈 풍차와 같은 움직임).
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.set(e.contentOffset.y);
  });
  const heroStyle = useAnimatedStyle(() => {
    const h = Math.max(1, heroHeight);
    return {
      opacity: interpolate(scrollY.get(), [0, h * 0.8], [1, 0], Extrapolation.CLAMP),
      transform: [{ translateY: interpolate(scrollY.get(), [-200, 0, h], [-100, 0, h * 0.5], Extrapolation.CLAMP) }],
    };
  });

  const account = useMemo(() => accounts.find((a) => a.id === id), [accounts, id]);
  const financials = useMemo(() => (account ? calcAccountFinancials(account, today) : null), [account, today]);

  if (!account || !financials) {
    return (
      <View style={styles.center}>
        <Text style={styles.notFound}>계좌를 찾을 수 없어요</Text>
      </View>
    );
  }

  const isSavings = account.type === 'savings';
  const isActive = account.status === 'active';
  const unit = isSavings ? '적금' : '예금';
  const paidCount = isSavings
    ? countElapsedInstallments(account.startDate, account.payDay ?? parseISODate(account.startDate).d, account.termMonths, today)
    : 0;
  const totalDays = Math.max(1, diffInDays(financials.maturityDate, account.startDate));
  const progress = isSavings
    ? paidCount / account.termMonths
    : Math.min(1, Math.max(0, diffInDays(today, account.startDate) / totalDays));
  // 진행 칸: 적금은 납입 회차, 예금은 지난 개월 수만큼 칠한다
  const filledTicks = isSavings ? paidCount : Math.floor(progress * account.termMonths);
  const canCloseMatured = financials.daysToMaturity <= 0;

  // 이 계좌가 채우는 풍차 날개 색. 풍차와 기간이 다르면 회색.
  const blades = settings.goals[account.type]?.blades ?? settings.windmillSize[account.type];
  const fits = fitsWindmill(account, blades);
  const tint = fits
    ? bladeColor(bladePosition(financials.maturityDate, blades), blades, 1, account.type)
    : 'rgba(142, 142, 147, 1)';
  const maturityMonth = parseISODate(financials.maturityDate).m;

  const statusLabel =
    account.status === 'closed' ? '중도 해지' : account.status === 'matured' ? '만기 해지' : formatDday(financials.daysToMaturity);
  const heroCaption = isActive
    ? `${formatDateFull(financials.maturityDate)}에 받아요 · 세후`
    : account.status === 'matured'
      ? '만기 해지한 계좌예요 · 세후'
      : '만기 전에 해지한 계좌예요 · 만기 기준 세후';

  function confirm(title: string, message: string, action: string, onConfirm: () => Promise<void>, destructive = false) {
    Alert.alert(title, message, [
      { text: '취소', style: 'cancel' },
      {
        text: action,
        style: destructive ? 'destructive' : 'default',
        onPress: async () => {
          setBusy(true);
          try {
            await onConfirm();
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  }

  function handleEarlyClose() {
    confirm('중도 해지', '만기 전에 해지했나요? 종료된 계좌로 옮겨져요.', '중도 해지', async () => {
      const id = account!.id;
      await closeAccount(id, 'closed');
      router.back();
      notifyUndoable('중도 해지했어요', () => reopenAccount(id));
    });
  }

  function handleMaturedClose() {
    confirm('만기 해지', '만기가 되어 해지했나요? 종료된 계좌로 옮겨져요.', '만기 해지', async () => {
      const id = account!.id;
      await closeAccount(id, 'matured');
      router.back();
      notifyUndoable('만기 해지했어요', () => reopenAccount(id));
    });
  }

  function handleDelete() {
    confirm(
      '계좌 삭제',
      `'${account!.name}' 계좌를 삭제할까요?`,
      '삭제',
      async () => {
        // 삭제 직후 잠깐 '되돌리기'를 보여 주려고 지우기 전 내용을 들고 있는다.
        const snapshot = account!;
        await removeAccount(snapshot.id);
        router.back();
        notifyUndoable('계좌를 삭제했어요', () => restoreAccount(snapshot));
      },
      true
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: '', headerTransparent: true }} />
      <HeaderActions right={{ label: '편집', onPress: () => router.push(`/edit-account/${account.id}`) }} />

      {/* iOS: 해지는 아래 툴바에. 되돌릴 수 있는 행동이라 확인 창 뒤에 '되돌리기'가 뜬다. */}
      {IOS && (
        <Stack.Toolbar placement="bottom">
          <Stack.Toolbar.Spacer />
          {isActive ? (
            <>
              <Stack.Toolbar.Button disabled={busy} onPress={handleEarlyClose}>
                중도 해지
              </Stack.Toolbar.Button>
              <Stack.Toolbar.Button
                variant={canCloseMatured ? 'prominent' : undefined}
                disabled={busy || !canCloseMatured}
                onPress={handleMaturedClose}
                accessibilityHint={canCloseMatured ? undefined : `${formatDateFull(financials.maturityDate)}부터 누를 수 있어요`}
              >
                만기 해지
              </Stack.Toolbar.Button>
            </>
          ) : (
            <Stack.Toolbar.Button disabled={busy} onPress={() => reopenAccount(account.id)}>
              진행 중으로 되돌리기
            </Stack.Toolbar.Button>
          )}
          <Stack.Toolbar.Spacer />
        </Stack.Toolbar>
      )}

      {/* 하늘은 뒤에 고정: 시트 둥근 모서리 밑까지 깔린다 */}
      <HeroSky type={account.type} height={topOffset + heroHeight + 40} />

      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingTop: topOffset }}
      >
        <Animated.View style={[styles.hero, heroStyle]} onLayout={(e) => setHeroHeight(e.nativeEvent.layout.height)}>
          <View style={styles.heroSubRow}>
            <View style={[styles.dot, { backgroundColor: tint }]} />
            <Text style={styles.heroSub} numberOfLines={2}>
              {[account.name, account.bank, `${unit} ${account.rate > 0 ? formatPercent(account.rate) : '금리 미입력'}`]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
          <Text style={styles.heroAmount} accessibilityRole="header" adjustsFontSizeToFit numberOfLines={1}>
            {formatWon(financials.maturityPayout)}
          </Text>
          <Text style={styles.heroCaption}>{heroCaption}</Text>
          <View style={styles.chips}>
            <View style={styles.chip}>
              <Text style={[styles.chipText, styles.chipTextStrong]}>{statusLabel}</Text>
            </View>
            <View style={styles.chip}>
              <Text style={styles.chipText}>{fits ? `${maturityMonth}월 날개` : '풍차 밖'}</Text>
            </View>
          </View>
        </Animated.View>

        <View
          style={[
            styles.sheet,
            { minHeight: windowHeight, paddingBottom: insets.bottom + (IOS ? TOOLBAR_HEIGHT : 0) + spacing.xxl },
          ]}
        >
          {isActive && (
            <View style={styles.progressCard}>
              <View style={styles.progressHeader}>
                <Text style={styles.progressTitle}>
                  {isSavings
                    ? `${account.termMonths}회 중 ${paidCount}회 납입`
                    : `${account.termMonths}개월 중 ${filledTicks}개월 지남`}
                </Text>
                <Text style={styles.progressPercent}>{Math.round(progress * 100)}%</Text>
              </View>
              <Ticks count={account.termMonths} filled={filledTicks} color={tint} />
              <Text style={styles.progressCaption}>
                {isSavings
                  ? `지금까지 넣은 돈 ${formatWon(financials.currentPrincipal)} · 매월 ${account.payDay}일 ${formatWon(account.amount)}`
                  : `예치금 ${formatWon(account.amount)}`}
              </Text>
            </View>
          )}

          <GroupedSection title="만기 정보">
            <ListRow title="가입일" detail={formatDateFull(account.startDate)} />
            <ListRow title="만기일" detail={formatDateFull(financials.maturityDate)} />
            <ListRow title="가입 기간" detail={`${account.termMonths}개월`} />
            {isSavings && <ListRow title="월 납입일" detail={`매월 ${account.payDay}일`} />}
          </GroupedSection>

          <GroupedSection title="금액">
            <ListRow title={isSavings ? '월 납입액' : '예치금'} detail={formatWon(account.amount)} />
            <ListRow title="현재까지 원금" detail={formatWon(financials.currentPrincipal)} />
            <ListRow title="예상 이자 (세후)" detail={formatWon(financials.afterTaxInterest)} />
            <ListRow title="과세 구분" detail={TAX_TYPE_LABELS[account.taxType]} />
          </GroupedSection>

          {account.memo ? (
            <GroupedSection title="메모">
              <ListRow title={account.memo} />
            </GroupedSection>
          ) : null}

          {/* Android에는 아래 툴바가 없어 해지·되돌리기를 목록에 둔다 */}
          {!IOS && isActive && (
            <GroupedSection title="해지">
              <ListRow title="중도 해지" tint="primary" onPress={busy ? undefined : handleEarlyClose} />
              {/* 만기 해지는 만기일이 된 뒤에만 누를 수 있다 */}
              <ListRow
                title="만기 해지"
                tint="primary"
                disabled={!canCloseMatured}
                onPress={busy ? undefined : handleMaturedClose}
              />
            </GroupedSection>
          )}
          {!IOS && !isActive && (
            <GroupedSection>
              <ListRow title="진행 중으로 되돌리기" tint="primary" onPress={busy ? undefined : () => reopenAccount(account.id)} />
            </GroupedSection>
          )}

          <GroupedSection>
            <ListRow title="계좌 삭제" tint="destructive" onPress={busy ? undefined : handleDelete} />
          </GroupedSection>
        </View>
      </Animated.ScrollView>
    </>
  );
}

/** 진행 칸: 한 칸이 한 달(적금은 한 회 납입). 화면이 열리면 왼쪽부터 한 칸씩 차오른다. */
function Ticks({ count, filled, color }: { count: number; filled: number; color: string }) {
  return (
    <View style={styles.ticks} accessible accessibilityRole="image" accessibilityLabel={`${count}칸 중 ${filled}칸`}>
      {Array.from({ length: count }, (_, i) => (
        <Tick key={i} on={i < filled} delay={i * 35} color={color} />
      ))}
    </View>
  );
}

function Tick({ on, delay, color }: { on: boolean; delay: number; color: string }) {
  const fill = useSharedValue(0);
  useEffect(() => {
    fill.set(withDelay(delay, withSpring(on ? 1 : 0, SPRING)));
  }, [on, delay, fill]);
  // 칸 안에서 왼쪽부터 오른쪽으로 차오른다
  const style = useAnimatedStyle(() => ({ opacity: fill.get(), transform: [{ scaleX: fill.get() }] }));
  return (
    <View style={styles.tick}>
      <Animated.View style={[styles.tickFill, { backgroundColor: color, transformOrigin: 'left' }, style]} />
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notFound: {
    color: colors.textMuted,
  },
  hero: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxl + spacing.sm,
    gap: 6,
  },
  heroSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  heroSub: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  // 하늘 위 큰 숫자: 큰 글자는 자간을 좁히고 줄 간격을 줄인다
  heroAmount: {
    marginTop: spacing.xs,
    fontSize: 44,
    lineHeight: 50,
    fontWeight: '700',
    letterSpacing: -1.5,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  heroCaption: {
    fontSize: 15,
    fontWeight: '500',
    color: colors.text,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  chip: {
    minHeight: 30,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    justifyContent: 'center',
    backgroundColor: colors.chipOnSky,
  },
  chipText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  chipTextStrong: {
    fontWeight: '700',
  },
  // 하늘 위로 덮어 올라오는 판 (홈 시트와 같은 모양)
  sheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    gap: spacing.xl - 4,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: -4 },
  },
  progressCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.xl - 4,
    paddingVertical: spacing.lg,
    gap: spacing.md - 2,
  },
  progressHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  progressTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: colors.text,
  },
  progressPercent: {
    fontSize: 15,
    color: colors.textMuted,
  },
  ticks: {
    flexDirection: 'row',
    gap: 4,
  },
  tick: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.barEmpty,
    overflow: 'hidden',
  },
  tickFill: {
    ...StyleSheet.absoluteFill,
    borderRadius: 4,
  },
  progressCaption: {
    fontSize: 13,
    color: colors.textMuted,
  },
});
