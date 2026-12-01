import { motion } from 'framer-motion';
import { Pressable } from 'react-native';

const spring = {
  type: 'spring',
  stiffness: 420,
  damping: 18,
  mass: 0.65,
};

export default function SpringPressable({ children, onPress, style, disabled = false }) {
  return (
    <motion.div
      style={{ width: '100%', borderRadius: 26, transformOrigin: 'center' }}
      whileHover={{ scale: 1.025 }}
      whileTap={{ scale: 1.1}}
      transition={spring}
    >
      <Pressable style={style} onPress={onPress} disabled={disabled}>
        {children}
      </Pressable>
    </motion.div>
  );
}
