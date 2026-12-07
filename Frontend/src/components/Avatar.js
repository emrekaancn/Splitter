import { View, StyleSheet } from 'react-native';
import { PhosphorIcon } from './PhosphorIcon';
import { getAvatarOption } from '../constants/avatars';

/** Kullanıcının seçtiği avatar ikonu; renkli zemin üzerinde. */
export default function Avatar({ avatarKey, size = 40, style }) {
  const option = getAvatarOption(avatarKey);
  return (
    <View
      style={[
        styles.base,
        {
          width: size,
          height: size,
          borderRadius: size * 0.36,
          backgroundColor: option.color + '22',
          borderColor: option.color + '66',
        },
        style,
      ]}
    >
      <PhosphorIcon name={option.icon} size={size * 0.56} color={option.color} weight="duotone" />
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});
