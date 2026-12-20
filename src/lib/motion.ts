import { FadeIn, FadeOut, LinearTransition, ReduceMotion, type WithSpringConfig } from 'react-native-reanimated';

/**
 * 앱 전체에서 쓰는 스프링. Apple의 '감쇠비 + 반응 시간' 두 값으로 정한다 (WWDC 2018 Designing Fluid Interfaces).
 * 스프링은 지금 화면에 보이는 값에서 출발하므로 움직이는 도중에 다시 눌러도 끊기지 않는다.
 * 시스템의 '동작 줄이기'를 켜면 스프링 대신 바로 끝 상태로 간다 (ReduceMotion.System).
 */

/** 기본: 튀지 않고 부드럽게 멈춘다 (감쇠비 1.0, 반응 0.4초) */
export const SPRING: WithSpringConfig = { duration: 400, dampingRatio: 1, reduceMotion: ReduceMotion.System };

/** 누를 때: 손가락 아래에서 바로 줄어든다 */
export const PRESS_SPRING: WithSpringConfig = { duration: 150, dampingRatio: 1, reduceMotion: ReduceMotion.System };

/** 누른 버튼이 놓였을 때 제자리로: 살짝 탄력 (사용자의 동작이 만든 움직임이라 약간의 튐이 어울린다) */
export const RELEASE_SPRING: WithSpringConfig = { duration: 350, dampingRatio: 0.8, reduceMotion: ReduceMotion.System };

/** 눌렀을 때 줄어드는 비율 */
export const PRESSED_SCALE = 0.97;

/** 목록의 행이 생기거나 사라질 때 나머지 행이 제자리로 미끄러진다 */
export const layoutSpring = LinearTransition.springify(400).dampingRatio(1).reduceMotion(ReduceMotion.System);

/** 새로 나타나는 내용: 짧게 서서히 */
export const enterFade = FadeIn.duration(220).reduceMotion(ReduceMotion.System);

/** 사라지는 내용: 나타날 때보다 조금 더 빨리 */
export const exitFade = FadeOut.duration(160).reduceMotion(ReduceMotion.System);
