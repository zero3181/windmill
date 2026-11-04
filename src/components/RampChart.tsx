import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatManwon } from '../lib/format';
import { colors, radius, spacing } from '../theme';
import type { AccountType } from '../types/account';

/**
 * 풍차를 다 채울 때까지 들어가는 돈. 적금은 가입한 계좌 수만큼 매달 넣는 돈이 커지고,
 * 예금은 매달 하나씩 넣은 돈이 쌓인다. 막대가 날개 수만큼 커지다 마지막 달에 가장 크다.
 */
export function RampChart({ perAccount, blades, type }: { perAccount: number; blades: number; type: AccountType }) {
  const max = perAccount * blades;
  const savings = type === 'savings';
  const accent = savings ? colors.primary : colors.deposit;
  const soft = savings ? colors.primarySoft : colors.depositSoft;
  const title = savings ? '최대 월 납입액' : '필요한 목돈';
  const lastLabel = savings ? `${blades}개월째 ${formatManwon(max)}` : `${blades}개월 동안 ${formatManwon(max)}`;
  const note = savings
    ? `매달 ${formatManwon(perAccount)}씩 늘어나요.\n${blades}개월째에는 ${blades}개 계좌에 각각 ${formatManwon(perAccount)}씩 납입해요.`
    : `매달 ${formatManwon(perAccount)}짜리 예금을 하나씩 가입해요.\n${blades}개월 동안 모두 ${formatManwon(max)}이 들어가요.`;

  return (
    <View style={styles.card} accessible accessibilityLabel={`${title} ${formatManwon(max)}. ${note}`}>
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        <Text style={[styles.max, { color: accent }]} maxFontSizeMultiplier={1.4}>
          {formatManwon(max)}
        </Text>
      </View>
      <View style={styles.bars}>
        {Array.from({ length: blades }, (_, i) => (
          <View
            key={i}
            style={[
              styles.bar,
              { height: `${((i + 1) / blades) * 100}%`, backgroundColor: i === blades - 1 ? accent : soft },
            ]}
          />
        ))}
      </View>
      <View style={styles.labels}>
        <Text style={styles.label}>첫 달 {formatManwon(perAccount)}</Text>
        <Text style={[styles.labelLast, { color: accent }]}>{lastLabel}</Text>
      </View>
      <View style={styles.separator} />
      <Text style={styles.note}>{note}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: spacing.lg + 2,
    borderRadius: radius.lg - 2,
    backgroundColor: colors.card,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  title: {
    flexShrink: 1,
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  max: {
    fontSize: 24,
    fontWeight: '700',
  },
  bars: {
    height: 45,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 5,
  },
  bar: {
    flex: 1,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
  },
  labels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm + 2,
  },
  label: {
    fontSize: 13,
    color: colors.textMuted,
  },
  labelLast: {
    fontSize: 13,
    fontWeight: '700',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginVertical: spacing.md,
  },
  note: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.textMuted,
  },
});
