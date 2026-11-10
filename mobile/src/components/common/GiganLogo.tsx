import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  LinearGradient,
  Path,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { fontSize, radius, spacing, useTheme } from '../../theme';

/**
 * Official Gigan Finance Logo Badge ("Bunga Gigantea + Uang")
 * Uses the high-resolution master emblem `assets/icon.png` inside rounded modern containers.
 */
export function GiganLogoMark(props: {
  size?: number;
  rounded?: boolean;
}): React.JSX.Element {
  const size = props.size ?? 48;
  const br = props.rounded === false ? 0 : Math.round(size * 0.24);

  return (
    <Image
      source={require('../../../assets/icon.png')}
      style={{
        width: size,
        height: size,
        borderRadius: br,
      }}
      resizeMode="cover"
    />
  );
}

/**
 * Animated Splash Screen: "Bunga Gigantea + Uang yang Tumbuh & Mekar"
 *
 * Multi-Stage Organic Growth Animation:
 *  1. Golden Seed & Emerald Stem sprout upward from the soil base (`stemAnim`).
 *  2. Left & Right emerald leaves unfold outward (`leafAnim`).
 *  3. Back, Mid, and Front Gigantea Flower Petals bloom layer by layer (`innerBloomAnim` & `outerBloomAnim`).
 *  4. Golden Gigan Currency Coin ("G" / Money Emblem) rises and gleams at the heart of the flower (`coinAnim`),
 *     cross-fading smoothly with the high-resolution Gigantea + Money emblem and breathing gently (`pulseAnim`).
 */
export function BloomingSplashScreen(props: {
  subtitle?: string;
}): React.JSX.Element {
  const { dark } = useTheme();

  const stemAnim = useRef(new Animated.Value(0)).current;
  const leafAnim = useRef(new Animated.Value(0)).current;
  const innerBloomAnim = useRef(new Animated.Value(0)).current;
  const outerBloomAnim = useRef(new Animated.Value(0)).current;
  const coinAnim = useRef(new Animated.Value(0)).current;
  const masterEmblemAnim = useRef(new Animated.Value(0)).current;
  const textAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.sequence([
      // Stage 1: Stem & root sprout upward from the ground
      Animated.timing(stemAnim, {
        toValue: 1,
        duration: 380,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      // Stage 2: Base emerald leaves unfurl + center Gigantea bud opens
      Animated.parallel([
        Animated.spring(leafAnim, {
          toValue: 1,
          friction: 6,
          tension: 50,
          useNativeDriver: true,
        }),
        Animated.spring(innerBloomAnim, {
          toValue: 1,
          friction: 6,
          tension: 45,
          useNativeDriver: true,
        }),
      ]),
      // Stage 3: Outer Gigantea petals bloom wide + Golden Coin emerges at the heart
      Animated.parallel([
        Animated.spring(outerBloomAnim, {
          toValue: 1,
          friction: 5,
          tension: 40,
          useNativeDriver: true,
        }),
        Animated.spring(coinAnim, {
          toValue: 1,
          friction: 5,
          tension: 55,
          useNativeDriver: true,
        }),
      ]),
      // Stage 4: Full high-definition Gigantea + Money emblem locks in + Brand Title appears
      Animated.parallel([
        Animated.timing(masterEmblemAnim, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(textAnim, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    ]).start(() => {
      // Continuous gentle living flower pulse
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.05,
            duration: 950,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 950,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      ).start();
    });
  }, [
    coinAnim,
    innerBloomAnim,
    leafAnim,
    masterEmblemAnim,
    outerBloomAnim,
    pulseAnim,
    stemAnim,
    textAnim,
  ]);

  const stemTranslateY = stemAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [48, 0],
  });

  const leftLeafRotate = leafAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['38deg', '0deg'],
  });

  const rightLeafRotate = leafAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['-38deg', '0deg'],
  });

  const outerLeftRotate = outerBloomAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['30deg', '0deg'],
  });

  const outerRightRotate = outerBloomAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['-30deg', '0deg'],
  });

  const coinTranslateY = coinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [20, 0],
  });

  return (
    <View
      style={[
        styles.splashContainer,
        { backgroundColor: dark ? '#021B1A' : '#032624' },
      ]}
    >
      {/* Ambient Radial Rings */}
      <Animated.View
        style={[
          styles.auraOuter,
          {
            opacity: outerBloomAnim.interpolate({
              inputRange: [0, 1],
              outputRange: [0, 0.2],
            }),
            transform: [{ scale: pulseAnim }],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.auraInner,
          {
            opacity: innerBloomAnim.interpolate({
              inputRange: [0, 1],
              outputRange: [0, 0.32],
            }),
            transform: [{ scale: pulseAnim }],
          },
        ]}
      />

      {/* Blooming Gigantea + Money Stage */}
      <Animated.View style={[styles.stageBox, { transform: [{ scale: pulseAnim }] }]}>
        {/* Layer 1: Outer Blooming Gigantea Petals */}
        <Animated.View
          style={[
            styles.layerAbsolute,
            {
              opacity: outerBloomAnim,
              transform: [{ scale: outerBloomAnim }, { rotate: outerLeftRotate }],
            },
          ]}
        >
          <Svg width={200} height={200} viewBox="0 0 120 120">
            <Defs>
              <LinearGradient id="spOuterL" x1="20" y1="25" x2="60" y2="85" gradientUnits="userSpaceOnUse">
                <Stop offset="0%" stopColor="#5EEAD4" />
                <Stop offset="100%" stopColor="#0D9488" />
              </LinearGradient>
            </Defs>
            <Path d="M60 78C30 75 12 50 20 26C36 29 52 46 60 78Z" fill="url(#spOuterL)" />
          </Svg>
        </Animated.View>

        <Animated.View
          style={[
            styles.layerAbsolute,
            {
              opacity: outerBloomAnim,
              transform: [{ scale: outerBloomAnim }, { rotate: outerRightRotate }],
            },
          ]}
        >
          <Svg width={200} height={200} viewBox="0 0 120 120">
            <Defs>
              <LinearGradient id="spOuterR" x1="100" y1="25" x2="60" y2="85" gradientUnits="userSpaceOnUse">
                <Stop offset="0%" stopColor="#5EEAD4" />
                <Stop offset="100%" stopColor="#0D9488" />
              </LinearGradient>
            </Defs>
            <Path d="M60 78C90 75 108 50 100 26C84 29 68 46 60 78Z" fill="url(#spOuterR)" />
          </Svg>
        </Animated.View>

        {/* Layer 2: Inner & Center Crown Gigantea Petals */}
        <Animated.View
          style={[
            styles.layerAbsolute,
            {
              opacity: innerBloomAnim,
              transform: [{ scale: innerBloomAnim }],
            },
          ]}
        >
          <Svg width={200} height={200} viewBox="0 0 120 120">
            <Defs>
              <LinearGradient id="spInner" x1="60" y1="10" x2="60" y2="82" gradientUnits="userSpaceOnUse">
                <Stop offset="0%" stopColor="#CCFBF1" />
                <Stop offset="100%" stopColor="#14B8A6" />
              </LinearGradient>
            </Defs>
            <Path d="M60 78C38 66 29 40 38 18C51 27 57 46 60 78Z" fill="url(#spInner)" opacity={0.95} />
            <Path d="M60 78C82 66 91 40 82 18C69 27 63 46 60 78Z" fill="url(#spInner)" opacity={0.95} />
            <Path d="M60 10C75 28 77 53 60 78C43 53 45 28 60 10Z" fill="url(#spInner)" />
          </Svg>
        </Animated.View>

        {/* Layer 3: Sprouting Stem & Unfolding Money Leaves */}
        <Animated.View
          style={[
            styles.layerAbsolute,
            {
              opacity: stemAnim,
              transform: [{ translateY: stemTranslateY }, { scaleY: stemAnim }],
            },
          ]}
        >
          <Svg width={200} height={200} viewBox="0 0 120 120">
            <Defs>
              <LinearGradient id="spStem" x1="60" y1="74" x2="60" y2="112" gradientUnits="userSpaceOnUse">
                <Stop offset="0%" stopColor="#2DD4BF" />
                <Stop offset="100%" stopColor="#059669" />
              </LinearGradient>
            </Defs>
            <Path d="M60 76V108" stroke="url(#spStem)" strokeWidth="4.5" strokeLinecap="round" />
            <Ellipse cx="60" cy="109" rx="18" ry="3.5" fill="#14B8A6" opacity={0.45} />
          </Svg>
        </Animated.View>

        <Animated.View
          style={[
            styles.layerAbsolute,
            {
              opacity: leafAnim,
              transform: [{ scale: leafAnim }, { rotate: leftLeafRotate }],
            },
          ]}
        >
          <Svg width={200} height={200} viewBox="0 0 120 120">
            <Defs>
              <LinearGradient id="spLeafL" x1="15" y1="68" x2="60" y2="95" gradientUnits="userSpaceOnUse">
                <Stop offset="0%" stopColor="#34D399" />
                <Stop offset="100%" stopColor="#059669" />
              </LinearGradient>
            </Defs>
            <Path d="M60 90C38 90 21 81 14 68C32 68 47 75 60 90Z" fill="url(#spLeafL)" />
            <Path d="M57 88C42 84 30 78 21 71" stroke="#A7F3D0" strokeWidth="1.5" strokeLinecap="round" />
          </Svg>
        </Animated.View>

        <Animated.View
          style={[
            styles.layerAbsolute,
            {
              opacity: leafAnim,
              transform: [{ scale: leafAnim }, { rotate: rightLeafRotate }],
            },
          ]}
        >
          <Svg width={200} height={200} viewBox="0 0 120 120">
            <Defs>
              <LinearGradient id="spLeafR" x1="105" y1="68" x2="60" y2="95" gradientUnits="userSpaceOnUse">
                <Stop offset="0%" stopColor="#34D399" />
                <Stop offset="100%" stopColor="#059669" />
              </LinearGradient>
            </Defs>
            <Path d="M60 90C82 90 99 81 106 68C88 68 73 75 60 90Z" fill="url(#spLeafR)" />
            <Path d="M63 88C78 84 90 78 99 71" stroke="#A7F3D0" strokeWidth="1.5" strokeLinecap="round" />
          </Svg>
        </Animated.View>

        {/* Layer 4: Rising Golden Coin ("G" Currency Emblem) at the Heart of the Flower */}
        <Animated.View
          style={[
            styles.layerAbsolute,
            {
              opacity: coinAnim,
              transform: [{ translateY: coinTranslateY }, { scale: coinAnim }],
            },
          ]}
        >
          <Svg width={200} height={200} viewBox="0 0 120 120">
            <Defs>
              <LinearGradient id="spGold" x1="40" y1="36" x2="80" y2="78" gradientUnits="userSpaceOnUse">
                <Stop offset="0%" stopColor="#FEF08A" />
                <Stop offset="50%" stopColor="#F59E0B" />
                <Stop offset="100%" stopColor="#B45309" />
              </LinearGradient>
            </Defs>
            <Circle cx="60" cy="56" r="20" fill="url(#spGold)" stroke="#FEF3C7" strokeWidth="2.5" />
            <Circle
              cx="60"
              cy="56"
              r="15.5"
              stroke="#78350F"
              strokeWidth="1"
              strokeDasharray="3 2"
              opacity={0.5}
            />
            <SvgText
              x="60"
              y="62"
              fill="#451A03"
              fontSize="18"
              fontWeight="900"
              textAnchor="middle"
            >
              G
            </SvgText>
          </Svg>
        </Animated.View>

        {/* Layer 5: Full High-Resolution Gigantea + Money Master Emblem Reveal */}
        <Animated.View
          style={[
            styles.masterLogoOverlay,
            {
              opacity: masterEmblemAnim,
              transform: [
                {
                  scale: masterEmblemAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.85, 1],
                  }),
                },
              ],
            },
          ]}
        >
          <Image
            source={require('../../../assets/icon.png')}
            style={styles.masterLogoImg}
            resizeMode="cover"
          />
        </Animated.View>
      </Animated.View>

      {/* Brand Title & Subtitle */}
      <Animated.View
        style={{
          alignItems: 'center',
          opacity: textAnim,
          transform: [
            {
              translateY: textAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [12, 0],
              }),
            },
          ],
        }}
      >
        <Text style={styles.brandTitle}>GIGAN FINANCE</Text>
        <Text style={styles.brandTagline}>
          {props.subtitle ?? 'Tumbuhkan Kesehatan Keuangan Pribadi & Keluarga'}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  splashContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  auraOuter: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: '#14B8A6',
  },
  auraInner: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: '#F59E0B',
  },
  stageBox: {
    width: 200,
    height: 200,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  layerAbsolute: {
    position: 'absolute',
    width: 200,
    height: 200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  masterLogoOverlay: {
    position: 'absolute',
    width: 164,
    height: 164,
    borderRadius: radius.xl,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'rgba(94, 234, 212, 0.35)',
  },
  masterLogoImg: {
    width: '100%',
    height: '100%',
  },
  brandTitle: {
    color: '#FFFFFF',
    fontSize: fontSize.xxl,
    fontWeight: '900',
    letterSpacing: 2,
    textAlign: 'center',
  },
  brandTagline: {
    color: '#99F6E4',
    fontSize: fontSize.xs,
    fontWeight: '600',
    marginTop: 6,
    textAlign: 'center',
  },
});
