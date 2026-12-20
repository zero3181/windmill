import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Reanimated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccountListItem } from '../components/AccountListItem';
import { EmptyState } from '../components/EmptyState';
import { HeroSky } from '../components/HeroSky';
import { HomeMenu, type HomeMenuItem } from '../components/HomeMenu';
import { SamplePreview } from '../components/SamplePreview';
import { PrimaryButton, Segmented } from '../components/ui/Controls';
import { Card, GroupedSection, ListRow } from '../components/ui/Grouped';
import { WindmillCard } from '../components/WindmillCard';
import { WindmillChecklist } from '../components/WindmillChecklist';
import { Toast } from '../components/Toast';
import { WindmillHero } from '../components/WindmillHero';
import { fitsWindmill } from '../lib/blades';
import { compareISODates, todayKST } from '../lib/calc';
import { buildChecklist, type ChecklistStep } from '../lib/checklist';
import { notifyUndoable, onSavedFeedback, successHaptic, type Feedback } from '../lib/feedback';
import { enterFade, exitFade, layoutSpring } from '../lib/motion';
import { selectWindmill, withFinancials } from '../lib/homeSelectors';
import { useAccounts } from '../store/AccountsContext';
import { useWindmillType } from '../store/WindmillTypeContext';
import { colors, spacing } from '../theme';
import type { Account, AccountType } from '../types/account';

const TYPE_LABEL = { savings: '적금', deposit: '예금' } as const;
const TYPES: AccountType[] = ['savings', 'deposit'];
/** iOS 내비게이션 바 높이 (홈은 투명 헤더라 그 아래부터 내용을 둔다) */
const NAV_BAR_HEIGHT = 52;

export default function HomeScreen() {
  const router = useRouter();
  const { accounts, loading, settings, updateSettings, closeAccount, reopenAccount, removeAccount, restoreAccount } =
    useAccounts();
  const { type, setType } = useWindmillType();
  const today = todayKST();
  const scrollRef = useRef<ScrollView>(null);
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  /** 투명 헤더(… 버튼) 아래에서 시작한다 */
  const topOffset = insets.top + NAV_BAR_HEIGHT;
  const [scrollY] = useState(() => new Animated.Value(0));
  const [fade] = useState(() => new Animated.Value(1));
  function handleTypeChange(next: AccountType) {
    fade.setValue(0);
    setType(next);
    Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: true }).start();
  }
  const [heroHeight, setHeroHeight] = useState(0);
  const [showMonths, setShowMonths] = useState(false);
  useEffect(() => {
    if (!showMonths) return;
    const t = setTimeout(() => setShowMonths(false), 3000);
    return () => clearTimeout(t);
  }, [showMonths]);
  const [toast, setToast] = useState<{ feedback: Feedback | null; id: number }>({ feedback: null, id: 0 });

  // 가입을 기록하고 돌아오면 맨 위로 올려 날개가 자라는 모습을 보여 주고, 안내와 진동을 낸다.
  useEffect(
    () =>
      onSavedFeedback((feedback) => {
        setToast((t) => ({ feedback, id: t.id + 1 }));
        // 가입을 기록했을 때만 맨 위로 올려 날개가 자라는 모습을 보여 주고 진동을 낸다.
        if (!feedback.undo) {
          scrollRef.current?.scrollTo({ y: 0, animated: true });
          successHaptic(feedback.celebrate);
        }
      }),
    []
  );

  // 소개를 아직 안 봤으면(처음 설치·초기화) 홈이 보일 때 소개를 연다. 소개를 여는 곳은 여기 하나뿐이라
  // 겹쳐 열리지 않고, 다른 화면이 닫히는 중에는 홈이 아직 보이지 않으므로 기다렸다가 연다.
  useFocusEffect(
    useCallback(() => {
      if (loading || settings.onboardingDone) return;
      router.push('/onboarding');
    }, [loading, settings.onboardingDone, router])
  );

  const activeAccounts = useMemo(() => accounts.filter((a) => a.status === 'active'), [accounts]);
  const endedCount = accounts.length - activeAccounts.length;

  // 풍차 목표가 있거나 계좌가 있는 종류만 보여 준다. 둘 다 있을 때만 적금/예금 전환이 나타난다.
  const typesInUse = useMemo(
    () => TYPES.filter((t) => settings.goals[t] || activeAccounts.some((a) => a.type === t)),
    [settings.goals, activeAccounts]
  );
  const showTypeSwitch = typesInUse.length > 1;
  useEffect(() => {
    if (typesInUse.length === 1 && typesInUse[0] !== type) setType(typesInUse[0]);
  }, [typesInUse, type, setType]);

  const goal = settings.goals[type];
  const blades = goal?.blades ?? settings.windmillSize[type];

  const items = useMemo(() => withFinancials(activeAccounts, today), [activeAccounts, today]);
  const typeItems = useMemo(
    () =>
      items
        .filter((i) => i.account.type === type)
        .sort((a, b) => a.financials.daysToMaturity - b.financials.daysToMaturity),
    [items, type]
  );
  const windmill = useMemo(() => selectWindmill(items, type, today, blades), [items, type, today, blades]);
  const checklist = useMemo(
    () => (goal ? buildChecklist(goal, type, activeAccounts, today) : null),
    [goal, type, activeAccounts, today]
  );

  // 만기일이 지났는데 아직 해지를 기록하지 않은 계좌: 할 일 맨 위에서 먼저 정리하게 한다.
  const matured = useMemo(
    () =>
      activeAccounts
        .filter((a) => a.type === type && compareISODates(a.maturityDate, today) <= 0)
        .sort((a, b) => compareISODates(a.maturityDate, b.maturityDate)),
    [activeAccounts, type, today]
  );

  // 목록에서 밀거나 길게 눌러 바로 처리: 확인 창 대신 '되돌리기'로 실수를 되돌릴 수 있게 한다.
  async function handleQuickClose(account: Account) {
    await closeAccount(account.id, 'closed');
    notifyUndoable('중도 해지했어요', () => reopenAccount(account.id));
  }

  async function handleQuickDelete(account: Account) {
    await removeAccount(account.id);
    notifyUndoable('계좌를 삭제했어요', () => restoreAccount(account));
  }

  async function handleRenew(account: Account) {
    await closeAccount(account.id, 'matured');
    // 만기로 빈 날개 자리를 같은 조건으로 다시 채운다.
    const prefill = { type, amount: checklist?.perAccount ?? account.amount, termMonths: checklist?.termMonths ?? account.termMonths };
    router.push({
      pathname: '/add-account',
      params: { prefill: JSON.stringify(prefill), step: String(Math.max(1, checklist?.doneCount ?? 1)) },
    });
  }

  function handleJoin(step: ChecklistStep) {
    const prefill = { type, amount: checklist?.perAccount, termMonths: checklist?.termMonths };
    router.push({ pathname: '/add-account', params: { prefill: JSON.stringify(prefill), step: String(step.index + 1) } });
  }


  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator />
      </View>
    );
  }

  const otherType = TYPES.find((t) => t !== type)!;
  const hasData = typesInUse.length > 0;

  const summaryCard = (
    <WindmillCard
      windmill={windmill}
      type={type}
      size={blades}
      onSizeChange={
        goal
          ? undefined
          : (size) => updateSettings({ windmillSize: { ...settings.windmillSize, [type]: size } })
      }
      emptyLabel={`첫 ${TYPE_LABEL[type]}을 가입하면 여기에 가입~만기 그래프가 생겨요`}
    />
  );

  const todoSection = checklist ? (
      <WindmillChecklist
        checklist={checklist}
        type={type}
        today={today}
        onJoin={handleJoin}
        reminderDate={
          // 이미 지난 알림 날짜는 보여 주지 않는다 (다시 고르게 한다)
          settings.stepReminder[type] && compareISODates(settings.stepReminder[type]!, today) >= 0
            ? settings.stepReminder[type]
            : undefined
        }
        matured={matured}
        onRenew={handleRenew}
        onCloseMatured={async (account) => {
          await closeAccount(account.id, 'matured');
          notifyUndoable('만기 해지했어요', () => reopenAccount(account.id));
        }}
        onReminder={(step) =>
          router.push({
            pathname: '/step-reminder',
            params: { type, month: step.month, step: String(step.index + 1) },
          })
        }
      />
    ) : (
      <Card style={styles.goalPrompt}>
        <Text style={styles.goalTitle}>할 일 안내 받기</Text>
        <Text style={styles.goalBody}>날개 수와 금액만 정하면 할 일을 알려드려요.</Text>
        <PrimaryButton
          label="풍차 만들기"
          onPress={() => router.push({ pathname: '/create-windmill', params: { type } })}
        />
      </Card>
    );

  // 오른쪽 위 더 보기 메뉴 (iOS·Android 같은 항목)
  const menuItems: HomeMenuItem[] = [
    ...(goal
      ? [
          {
            label: `${TYPE_LABEL[type]} 풍차 수정`,
            icon: { ios: 'slider.horizontal.3', android: 'tune' },
            onPress: () => router.push({ pathname: '/create-windmill', params: { type } }),
          } as HomeMenuItem,
        ]
      : []),
    ...(typesInUse.length > 0 && !settings.goals[otherType]
      ? [
          {
            label: `${TYPE_LABEL[otherType]} 풍차도 만들기`,
            icon: { ios: 'plus', android: 'add' },
            onPress: () => router.push({ pathname: '/create-windmill', params: { type: otherType } }),
          } as HomeMenuItem,
        ]
      : []),
    {
      label: '계좌 직접 등록',
      icon: { ios: 'square.and.pencil', android: 'edit_square' },
      onPress: () => router.push('/add-account'),
    },
    { label: '금리 비교', icon: { ios: 'percent', android: 'percent' }, onPress: () => router.push('/rates') },
    {
      label: '풍차돌리기란?',
      icon: { ios: 'questionmark.circle', android: 'help' },
      onPress: () => router.push('/guide'),
    },
    { label: '설정', icon: { ios: 'gearshape', android: 'settings' }, onPress: () => router.push('/settings') },
  ];

  return (
    <>
      <HomeMenu items={menuItems} />

      {/* 풍차 뒤 하늘: 화면 맨 위부터 시트 둥근 모서리 밑까지 깔린다 */}
      {hasData && <HeroSky type={type} height={topOffset + heroHeight + 40} />}

      {hasData && (
        // 풍차는 뒤쪽 층에 고정: 스크롤하면 절반 속도로 올라가며 흐려지고, 아래 시트가 덮는다.
        <Animated.View
          pointerEvents="none"
          onLayout={(e) => setHeroHeight(e.nativeEvent.layout.height)}
          style={[
            styles.heroLayer,
            {
              top: topOffset,
              opacity: Animated.multiply(
                fade,
                scrollY.interpolate({ inputRange: [0, heroHeight || 1], outputRange: [1, 0.2], extrapolate: 'clamp' })
              ),
              transform: [
                {
                  translateY: scrollY.interpolate({
                    inputRange: [-200, 0, heroHeight || 1],
                    outputRange: [100, 0, -(heroHeight || 1) * 0.5],
                    extrapolateRight: 'clamp',
                  }),
                },
              ],
            },
          ]}
        >
          <WindmillHero
            blades={blades}
            filled={windmill.filledBlades}
            type={type}
            months={windmill.bladeMonths}
            showMonths={showMonths}
          />
        </Animated.View>
      )}

      <Animated.ScrollView
        ref={scrollRef}
        contentInsetAdjustmentBehavior="never"
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
        contentContainerStyle={{ paddingTop: topOffset }}
      >
        {hasData ? (
          <>
            {/* 풍차가 비쳐 보이는 빈칸. 누르면 각 날개가 몇 월인지 보여 준다. */}
            <Pressable
              style={{ height: heroHeight }}
              onPress={() => setShowMonths(true)}
              accessibilityRole="button"
              accessibilityLabel="풍차"
              accessibilityHint="각 날개가 몇 월인지 보여 줘요"
            />
            <View style={[styles.sheet, { minHeight: windowHeight }]}>
              {showTypeSwitch && (
                <Segmented
                  options={[
                    { value: 'savings', label: '적금 풍차' },
                    { value: 'deposit', label: '예금 풍차' },
                  ]}
                  value={type}
                  onChange={handleTypeChange}
                />
              )}

              {/* 적금/예금을 바꾸면 짧게 흐려졌다 나타나 같은 화면 안에서 바뀌었음을 알린다 */}
              <Animated.View style={[styles.sheetBody, { opacity: fade }]}>
                {/* 할 일 한 줄을 맨 위에, 그 아래 가입~만기 그래프. 할 일 줄 높이가 바뀌면 아래가 스프링으로 따라 움직인다. */}
                {todoSection}
                <Reanimated.View layout={layoutSpring}>{summaryCard}</Reanimated.View>

                {typeItems.length > 0 && (
                  <Reanimated.View layout={layoutSpring}>
                    <GroupedSection title={`내 ${TYPE_LABEL[type]} ${typeItems.length}개`}>
                      {typeItems.map((item) => (
                        // 해지·삭제한 행은 사라지고 아래 행이 스프링으로 올라온다
                        <Reanimated.View key={item.account.id} entering={enterFade} exiting={exitFade} layout={layoutSpring}>
                          <AccountListItem
                            item={item}
                            outsideWindmill={!fitsWindmill(item.account, blades)}
                            onClose={handleQuickClose}
                            onDelete={handleQuickDelete}
                          />
                        </Reanimated.View>
                      ))}
                    </GroupedSection>
                  </Reanimated.View>
                )}

                {endedCount > 0 && (
                  <GroupedSection>
                    <ListRow title="종료된 계좌" detail={`${endedCount}개`} chevron onPress={() => router.push('/archive')} />
                  </GroupedSection>
                )}
              </Animated.View>
            </View>
          </>
        ) : (
          <View style={styles.content}>
            <EmptyState />
            <SamplePreview />
            {endedCount > 0 && (
              <GroupedSection>
                <ListRow title="종료된 계좌" detail={`${endedCount}개`} chevron onPress={() => router.push('/archive')} />
              </GroupedSection>
            )}
          </View>
        )}
      </Animated.ScrollView>
      <Toast
        message={toast.feedback?.message ?? null}
        id={toast.id}
        actionLabel={toast.feedback?.undo ? '되돌리기' : undefined}
        onAction={toast.feedback?.undo ? () => void toast.feedback?.undo?.() : undefined}
      />
    </>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  content: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxl * 2,
    gap: spacing.xl - 4,
  },
  sheetBody: {
    gap: spacing.xl - 4,
  },
  heroLayer: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  // 풍차 위로 덮어 올라오는 판: 배경색을 깔고 위쪽 모서리를 둥글게, 살짝 그림자를 준다.
  sheet: {
    // iPad처럼 넓은 화면에서는 읽기 편한 폭으로 가운데 둔다.
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    backgroundColor: colors.bg,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxl * 2,
    gap: spacing.xl - 4,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: -4 },
  },
  goalPrompt: {
    gap: spacing.sm,
  },
  goalTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: colors.text,
  },
  goalBody: {
    fontSize: 15,
    lineHeight: 20,
    color: colors.textMuted,
    marginBottom: spacing.xs,
  },
});
