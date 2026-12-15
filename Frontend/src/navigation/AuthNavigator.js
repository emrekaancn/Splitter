import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuth } from '../contexts/AuthContext';
import LoginScreen from '../screens/LoginScreen';
import RegisterScreen from '../screens/RegisterScreen';
import MainNavigator from './MainNavigator';
import { theme } from '../theme.js';

const Stack = createNativeStackNavigator();
const logo = require('../../assets/icon.png');

const AuthNavigator = () => {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    // Splash ekranıyla aynı zemin: açılışta renk sıçraması olmasın.
    return (
      <View style={styles.loadingScreen}>
        <Image source={logo} style={styles.logo} />
        <ActivityIndicator size="small" color={theme.accent} />
        <Text style={styles.loadingText}>Oturum hazırlanıyor</Text>
      </View>
    );
  }

  return (
    <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.bg } }}>
      {isAuthenticated ? (
        <Stack.Screen name="Main" component={MainNavigator} />
      ) : (
        <>
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="Register" component={RegisterScreen} />
        </>
      )}
    </Stack.Navigator>
  );
};

export default AuthNavigator;

const styles = StyleSheet.create({
  loadingScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.space.md,
    backgroundColor: theme.accentBg,
  },
  logo: { width: 72, height: 72, borderRadius: theme.radius.xl, marginBottom: theme.space.sm },
  loadingText: { color: theme.textOnDark, fontSize: theme.type.base, fontWeight: theme.weight.medium },
});
