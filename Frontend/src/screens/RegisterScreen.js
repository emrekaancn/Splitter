import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { theme } from '../theme.js';
import { CapsLockIndicator } from '../components/CapsLockIndicator';

export default function RegisterScreen({ navigation }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const { register } = useAuth();

  const handleCapsLock = (text) => {
    // Check if text contains uppercase letters and no lowercase letters
    const hasUppercase = /[A-Z]/.test(text);
    const hasLowercase = /[a-z]/.test(text);
    const hasLetters = /[a-zA-Z]/.test(text);
    
    // Caps lock is likely on if:
    // 1. Text has letters but no lowercase letters
    // 2. Text has uppercase letters
    setCapsLockOn(hasLetters && !hasLowercase && hasUppercase);
  };

  const handleRegister = async () => {
    console.log('Register button clicked');
    setErrorMessage('');

    const normalizedUsername = username.trim();
    const normalizedPassword = password.trim();
    const normalizedEmail = email.trim();
    const normalizedName = name.trim();

    const showError = (message) => {
      setErrorMessage(message);
      Alert.alert('Hata', message);
    };
    
    // Validation
    if (!normalizedUsername || !normalizedPassword || !normalizedEmail || !normalizedName || !confirmPassword.trim()) {
      showError('Tüm alanlar doldurulmalıdır');
      return;
    }

    if (normalizedPassword.length < 6) {
      showError('Şifre en az 6 karakter olmalıdır');
      return;
    }

    if (!/[A-Z]/.test(normalizedPassword)) {
      showError('Şifre en az bir büyük harf içermelidir');
      return;
    }

    if (!/[0-9]/.test(normalizedPassword)) {
      showError('Şifre en az bir sayı içermelidir');
      return;
    }

    if (normalizedPassword !== confirmPassword.trim()) {
      showError('Şifreler eşleşmiyor');
      return;
    }

    if (!normalizedEmail.includes('@') || !normalizedEmail.includes('.')) {
      showError('Geçerli bir e-posta adresi giriniz');
      return;
    }

    console.log('Validation passed, calling register API...');
    setLoading(true);
    try {
      const result = await register(
        normalizedUsername,
        normalizedPassword,
        normalizedEmail,
        normalizedName
      );
      
      console.log('Register result:', result);
      
      if (result.success) {
        console.log('Register successful');
        // Navigation will be handled by AuthNavigator
      } else {
        console.log('Register failed:', result.error);
        const message = result.error || 'Kayıt yapılamadı';
        setErrorMessage(message);
        Alert.alert('Kayıt Hatası', message);
      }
    } catch (error) {
      console.log('Register error:', error);
      setErrorMessage('Bir sorun oluştu');
      Alert.alert('Hata', 'Bir sorun oluştu');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView 
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContainer}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <View style={styles.logoContainer}>
            <Text style={styles.logo}>👤</Text>
          </View>
          <Text style={styles.title}>Yeni Hesap</Text>
          <Text style={styles.subtitle}>Split'e katılın</Text>
        </View>

        <View style={styles.form}>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Ad Soyad</Text>
            <TextInput
              style={styles.input}
              placeholder="Adınız soyadınız"
              placeholderTextColor={theme.textDim}
              value={name}
              onChangeText={setName}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Kullanıcı Adı</Text>
            <TextInput
              style={styles.input}
              placeholder="Kullanıcı adınız"
              placeholderTextColor={theme.textDim}
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>E-posta</Text>
            <TextInput
              style={styles.input}
              placeholder="ornek@email.com"
              placeholderTextColor={theme.textDim}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Şifre</Text>
            <TextInput
              style={styles.input}
              placeholder="En az 6 karakter, 1 büyük harf, 1 sayı"
              placeholderTextColor={theme.textDim}
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                handleCapsLock(text);
              }}
              secureTextEntry
            />
            <CapsLockIndicator isVisible={capsLockOn} />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Şifre Tekrar</Text>
            <TextInput
              style={styles.input}
              placeholder="Şifrenizi tekrar girin"
              placeholderTextColor={theme.textDim}
              value={confirmPassword}
              onChangeText={(text) => {
                setConfirmPassword(text);
                handleCapsLock(text);
              }}
              secureTextEntry
            />
            <CapsLockIndicator isVisible={capsLockOn} />
          </View>

          <TouchableOpacity
            style={[styles.button, loading && styles.buttonDisabled]}
            onPress={handleRegister}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>Kayıt Ol</Text>
            )}
          </TouchableOpacity>

          {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

          <View style={styles.footer}>
            <Text style={styles.footerText}>Zaten hesabınız var mı?</Text>
            <TouchableOpacity
              onPress={() => navigation.navigate('Login')}
            >
              <Text style={styles.footerLink}>Giriş Yap</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.bg,
  },
  scrollContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  header: {
    alignItems: 'center',
    marginBottom: 32,
  },
  logoContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: theme.accent,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    shadowColor: theme.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  logo: {
    fontSize: 40,
  },
  title: {
    fontSize: 32,
    fontWeight: '800',
    color: theme.text,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: theme.textDim,
    textAlign: 'center',
  },
  form: {
    width: '100%',
  },
  inputGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.text,
    marginBottom: 8,
  },
  input: {
    backgroundColor: theme.card,
    color: theme.text,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.border,
    fontSize: 16,
  },
  button: {
    backgroundColor: theme.accent,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginTop: 24,
    shadowColor: theme.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  errorText: {
    color: '#ff8a8a',
    fontSize: 14,
    fontWeight: '600',
    marginTop: 12,
    textAlign: 'center',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 32,
  },
  footerText: {
    color: theme.textDim,
    fontSize: 14,
    marginRight: 8,
  },
  footerLink: {
    color: theme.accent,
    fontSize: 14,
    fontWeight: '600',
  },
});
