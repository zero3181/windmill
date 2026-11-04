import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatManwon } from '../lib/format';
import { colors, radius, spacing } from '../theme';

/**
 * 적금 풍차에서 매달 넣는 돈이 늘어나는 모습: 가입한 계좌 수만큼 막대가 커지다
 * 날개 수째 달부터 그대로 간다. 1년 뒤 부담을 미리 보여 주려는 카드다.
 */
export function RampChart({ perAccount, blades }: { perAccount: number; blades: number }) {
  const max = perAccount * blades;
  const title = '최대 월 납입액';
  const note = `매달 ${formatManwon(perAccount)}씩 늘어나요.\n${blades}개월째부터는 ${blades}개 계좌에 각각 ${formatManwon(perAccount)}씩 넣어요.`;

  return (
    <View style={styles.card} accessible accessibilityLabel={`${title} ${formatManwon(max)}. ${note}`}>
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        <Text style={[styles.max, { color: colors.primary }]} maxFontSizeMultiplier={1.4}>
          {formatManwon(max)}
        </Text>
      </View>
      <View style={styles.bars}>
        {Array.from({ length: blades }, (_, i) => (
          <View
            key={i}
            style={[
              styles.bar,
              { height: `${((i + 1) / blades) * 100}%`, backgroundColor: i === blades - 1 ? colors.primary : colors.primarySoft },
            ]}
          />
        ))}
      </View>
      <View style={styles.labels}>
        <Text style={styles.label}>첫 달 {formatManwon(perAccount)}</Text>
        <Text style={[styles.labelLast, { color: colors.primary }]}>{blades}개월째부터 매달 {formatManwon(max)}</Text>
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
