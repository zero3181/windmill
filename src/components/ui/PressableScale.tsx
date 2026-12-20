import React from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { PRESS_SPRING, PRESSED_SCALE, RELEASE_SPRING } from '../../lib/motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
type AnimatedPressableProps = React.ComponentProps<typeof AnimatedPressable>;

/**
 * 손가락이 닿는 순간(놓을 때가 아니라) 살짝 줄어들고, 놓으면 스프링으로 돌아오는 버튼.
 * 스프링이라 빠르게 여러 번 눌러도 지금 크기에서 이어서 움직인다.
 */
export function PressableScale({
  style,
  onPressIn,
  onPressOut,
  scaleTo = PRESSED_SCALE,
  ...rest
}: Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
  /** 자리가 바뀔 때·나타날 때의 Reanimated 레이아웃 애니메이션 */
  layout?: AnimatedPressableProps['layout'];
  entering?: AnimatedPressableProps['entering'];
}) {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <AnimatedPressable
      {...rest}
      style={[style, animated]}
      onPressIn={(e) => {
        scale.set(withSpring(scaleTo, PRESS_SPRING));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.set(withSpring(1, RELEASE_SPRING));
        onPressOut?.(e);
      }}
    />
  );
}
