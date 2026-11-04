import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { PrimaryButton, Segmented } from '../components/ui/Controls';
import { GroupedSection, ListRow } from '../components/ui/Grouped';
import { HeaderActions } from '../components/ui/HeaderActions';
import { RampChart } from '../components/RampChart';
import { Windmill } from '../components/Windmill';
import { allBlades } from '../lib/blades';
import { formatManwon } from '../lib/format';
import { WINDMILL_SIZES, type WindmillSize } from '../lib/settings';
import { useAccounts } from '../store/AccountsContext';
import { useWindmillType } from '../store/WindmillTypeContext';
import { colors, radius, spacing } from '../theme';
import type { AccountType } from '../types/account';
import { FormScrollView } from '../components/ui/FormScrollView';

const UNIT: Record<AccountType, string> = { savings: '적금', deposit: '예금' };
/**
 * 처음 채워 둘 계좌 하나 금액. 적금은 월 10만 원, 예금은 100만 원
 * (예금은 큰 숫자가 부담스럽지 않게 낮게 둔다).
 */
const DEFAULT_PER_ACCOUNT: Record<AccountType, number> = { savings: 100_000, deposit: 1_000_000 };
/** 금액 칸: 전체 예산이 아니라 계좌 하나에 넣는 금액을 묻는다 */
const AMOUNT_TITLE: Record<AccountType, string> = {
  savings: '계좌 하나에 매달 납입할 금액',
  deposit: '계좌 하나에 넣을 금액',
};
const AMOUNT_PREFIX: Record<AccountType, string> = { savings: '월', deposit: '계좌당' };
const AMOUNT_FOOTER: Record<AccountType, string> = {
  savings: '모든 계좌의 납입액을 합친 월 전체 예산이 아니에요.',
  deposit: '모아 둔 목돈 전체가 아니라, 예금 하나에 넣을 금액이에요.',
};

/** 12개월은 '1년'처럼 읽기 쉽게 */
function termLabel(months: number): string {
  return months % 12 === 0 ? `${months / 12}년` : `${months}개월`;
}

function parseAmount(text: string): number {
  return Number(text.replace(/[^0-9]/g, '')) || 0;
}

/** 풍차 만들기: 종류·날개 수·금액만 정하면 할 일 목록이 만들어진다. type 파라미터가 있으면 그 풍차를 고친다. */
export default function CreateWindmillScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ type?: AccountType }>();
  const { accounts, settings, updateSettings } = useAccounts();
  const { setType: setHomeType } = useWindmillType();

  const editing = params.type ? settings.goals[params.type] : undefined;
  const [type, setType] = useState<AccountType>(params.type ?? 'savings');
  const [blades, setBlades] = useState<WindmillSize>(editing?.blades ?? 12);
  // 저장은 전체 금액(total)으로 하지만, 입력은 헷갈리지 않게 계좌 하나 금액으로 받는다.
  const [perAccount, setPerAccount] = useState(
    editing ? Math.floor(editing.total / editing.blades) : DEFAULT_PER_ACCOUNT[type],
  );
  const [amountTouched, setAmountTouched] = useState(Boolean(editing));
  const [amountFocused, setAmountFocused] = useState(false);
  const amountRef = useRef<TextInput>(null);

  function handleTypeChange(next: AccountType) {
    setType(next);
    // 금액을 아직 고치지 않았으면 종류에 맞는 초기 금액으로 바꾼다.
    if (!amountTouched) setPerAccount(DEFAULT_PER_ACCOUNT[next]);
  }

  // 날개 수와 기간이 다른 계좌는 풍차에 들어가지 않는다는 것을 미리 알려 준다.
  const outsideCount = accounts.filter((a) => a.status === 'active' && a.type === type && a.termMonths !== blades).length;
  const unit = UNIT[type];
  const term = termLabel(blades);
  const summary = `${unit} · ${blades}개 · 계좌당 ${type === 'savings' ? '월 ' : ''}${formatManwon(perAccount)}`;

  async function handleSave() {
    if (perAccount <= 0) {
      Alert.alert('금액을 입력해 주세요', `${AMOUNT_TITLE[type]}을 알려 주세요.`);
      return;
    }
    // 새로 만들다가 이미 있는 종류를 고르면 그 풍차를 덮어쓰게 되므로 먼저 묻는다.
    if (settings.goals[type] && editing !== settings.goals[type]) {
      Alert.alert(`${unit} 풍차가 이미 있어요`, '지금 정한 날개 수와 금액으로 바꿀까요?', [
        { text: '취소', style: 'cancel' },
        { text: '바꾸기', onPress: () => void save() },
      ]);
      return;
    }
    await save();
  }

  async function save() {
    await updateSettings({
      goals: { ...settings.goals, [type]: { blades, total: perAccount * blades } },
      windmillSize: { ...settings.windmillSize, [type]: blades },
    });
    setHomeType(type);
    router.back();
  }

  function handleRemove() {
    Alert.alert('풍차 지우기', '할 일만 지워지고, 등록한 계좌는 그대로 남아요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '지우기',
        style: 'destructive',
        onPress: async () => {
          await updateSettings({ goals: { ...settings.goals, [type]: undefined } });
          router.back();
        },
      },
    ]);
  }

  return (
    <>
      <Stack.Screen options={{ title: editing ? `${unit} 풍차 수정` : '풍차 만들기' }} />
      <HeaderActions left={{ label: '취소', onPress: () => router.back() }} />

      <FormScrollView contentContainerStyle={styles.content}>
        {!editing && (
          <View style={styles.intro}>
            <View style={styles.introText}>
              <Text style={styles.introTitle} accessibilityRole="header">
                내 속도에 맞는 저축 계획
              </Text>
              <Text style={styles.introSub}>매달 하나씩, 만기가 돌아오는 풍차를 만들어요.</Text>
            </View>
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Windmill blades={blades} filled={allBlades(blades)} width={52} type={type} />
            </View>
          </View>
        )}

        {!editing && (
          <Field title="어떤 풍차를 만들까요?">
            <Segmented
              options={[
                { value: 'savings', label: '적금 풍차' },
                { value: 'deposit', label: '예금 풍차' },
              ]}
              value={type}
              onChange={handleTypeChange}
            />
          </Field>
        )}

        <Field
          title="날개 수 · 가입할 계좌 수"
          footer={
            `매달 ${term} 만기 ${unit}을 하나씩, 총 ${blades}번 가입해요.` +
            (outsideCount > 0 ? ` ${term}이 아닌 ${unit} ${outsideCount}개는 날개를 채우지 않아요.` : '')
          }
        >
          <Segmented
            options={WINDMILL_SIZES.map((s) => ({ value: String(s), label: `${s}개` }))}
            value={String(blades)}
            onChange={(v) => setBlades(Number(v) as WindmillSize)}
          />
        </Field>

        <Field title={AMOUNT_TITLE[type]} footer={AMOUNT_FOOTER[type]}>
          <Pressable
            style={[styles.amount, amountFocused && styles.amountFocused]}
            onPress={() => amountRef.current?.focus()}
            accessible={false}
          >
            <Text style={styles.amountPrefix}>{AMOUNT_PREFIX[type]}</Text>
            <TextInput
              ref={amountRef}
              style={styles.amountInput}
              value={perAccount > 0 ? perAccount.toLocaleString('ko-KR') : ''}
              onChangeText={(t) => {
                setPerAccount(parseAmount(t));
                setAmountTouched(true);
              }}
              onFocus={() => setAmountFocused(true)}
              onBlur={() => setAmountFocused(false)}
              keyboardType="number-pad"
              placeholder={DEFAULT_PER_ACCOUNT[type].toLocaleString('ko-KR')}
              placeholderTextColor={colors.textFaint}
              textAlign="right"
              maxFontSizeMultiplier={1.3}
              accessibilityLabel={AMOUNT_TITLE[type]}
            />
            <Text style={styles.amountSuffix}>원</Text>
          </Pressable>
        </Field>

        {perAccount > 0 && <RampChart perAccount={perAccount} blades={blades} type={type} />}

        {editing && (
          <GroupedSection>
            <ListRow title="풍차 지우기" tint="destructive" onPress={handleRemove} />
          </GroupedSection>
        )}

        <View style={styles.footer}>
          {perAccount > 0 && <Text style={styles.summary}>{summary}</Text>}
          <PrimaryButton label={editing ? '이 계획으로 저장' : '이 계획으로 풍차 만들기'} onPress={handleSave} />
        </View>
      </FormScrollView>
    </>
  );
}

/** 굵은 제목 + 내용 + 설명. 시트 안에서 카드 없이 내용을 그대로 놓는 칸. */
function Field({ title, footer, children }: { title: string; footer?: string; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldTitle}>{title}</Text>
      {children}
      {footer ? <Text style={styles.fieldFooter}>{footer}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.lg + 4,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.xl + 4,
  },
  intro: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  introText: {
    flex: 1,
    gap: spacing.sm,
  },
  introTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.text,
  },
  introSub: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.textMuted,
  },
  field: {
    gap: spacing.md,
  },
  fieldTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  fieldFooter: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.textMuted,
  },
  amount: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: spacing.lg + 2,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
    borderRadius: radius.md + 4,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: colors.card,
  },
  amountFocused: {
    borderColor: colors.primary,
  },
  amountPrefix: {
    fontSize: 14,
    color: colors.textMuted,
  },
  amountInput: {
    flex: 1,
    fontSize: 30,
    fontWeight: '700',
    color: colors.text,
    paddingVertical: 0,
  },
  amountSuffix: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  footer: {
    gap: spacing.md,
    alignItems: 'stretch',
  },
  summary: {
    textAlign: 'center',
    fontSize: 13,
    color: colors.textMuted,
  },
});
