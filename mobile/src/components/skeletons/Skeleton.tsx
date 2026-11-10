import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View, type ViewStyle } from 'react-native';
import { radius, spacing, useTheme } from '../../theme';

/**
 * Animated skeleton placeholder shown while SQLite or network queries load.
 */
export function SkeletonBox(props: {
  height: number;
  width?: number | `${number}%`;
  style?: ViewStyle;
}): React.JSX.Element {
  const { colors } = useTheme();
  const opacity = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.9, duration: 650, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.45, duration: 650, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[
        styles.box,
        {
          height: props.height,
          width: props.width ?? '100%',
          backgroundColor: colors.skeleton,
          opacity,
        },
        props.style,
      ]}
    />
  );
}

export function DashboardSkeleton(): React.JSX.Element {
  return (
    <View style={{ padding: spacing.lg, gap: spacing.md }}>
      <SkeletonBox height={110} />
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <SkeletonBox height={80} style={{ flex: 1 }} />
        <SkeletonBox height={80} style={{ flex: 1 }} />
      </View>
      <SkeletonBox height={180} />
      <SkeletonBox height={68} />
      <SkeletonBox height={68} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: radius.lg,
  },
});

