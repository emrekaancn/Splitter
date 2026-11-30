import { Platform } from 'react-native';
import Constants from 'expo-constants';

const getExpoHost = () => {
  const hostUri =
    Constants.expoConfig?.hostUri ||
    Constants.manifest2?.extra?.expoClient?.hostUri ||
    Constants.manifest?.debuggerHost;

  return hostUri?.split(':')?.[0];
};

const DEFAULT_HOST = Platform.select({
  android: '10.0.2.2',
  ios: 'localhost',
  web: 'localhost',
  default: 'localhost',
});

const API_HOST = process.env.EXPO_PUBLIC_API_HOST ?? (Platform.OS === 'web' ? DEFAULT_HOST : getExpoHost() ?? DEFAULT_HOST);
const API_PORT = process.env.EXPO_PUBLIC_API_PORT ?? '5107';

export const API_BASE_URL = `http://${API_HOST}:${API_PORT}`;
