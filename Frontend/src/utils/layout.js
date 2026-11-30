import { Platform, StatusBar } from 'react-native';

// Bunu bir ok fonksiyonu (arrow function) haline getirdik
export const headerTopPadding = () => {
  return Platform.OS === 'android' 
    ? StatusBar.currentHeight ?? 24 
    : 0;
};