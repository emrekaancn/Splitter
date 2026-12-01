import { useRef } from 'react';
import { Animated, Pressable } from 'react-native';

const SPRING_CONFIG = {
  useNativeDriver: true,
  speed: 24,
  bounciness: 8,
};

export default function SpringPressable({ children, onPress, style, disabled = false }) {
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = (value, config = {}) => {
    Animated.spring(scale, {
      ...SPRING_CONFIG,
      toValue: value,
      ...config,
    }).start();
  };

  const handlePressOut = () => {
    Animated.sequence([
      Animated.spring(scale, { ...SPRING_CONFIG, toValue: 1.035 }),
      Animated.spring(scale, { ...SPRING_CONFIG, toValue: 1 }),
    ]).start();
  };

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        style={style}
        onPress={onPress}
        disabled={disabled}
        onPressIn={() => animateTo(0.965, { speed: 32, bounciness: 4 })}
        onPressOut={handlePressOut}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}
