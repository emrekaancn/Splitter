import React, { useState } from 'react';
import { ActivityIndicator, View, Text, TextInput, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { useAuth } from '../contexts/AuthContext';

function LoginScreen({ navigation }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const { login } = useAuth();

  const handleLogin = async () => {
    const normalizedEmail = email.trim();
    const normalizedPassword = password.trim();

    setErrorMessage('');

    if (!normalizedEmail || !normalizedPassword) {
      Alert.alert('Hata', 'Lütfen tüm alanları doldurun.');
      setErrorMessage('Lütfen tüm alanları doldurun.');
      return;
    }

    setLoading(true);
    try {
      const result = await login(normalizedEmail, normalizedPassword);
      if (result && result.success) {
        console.log("Giriş başarılı!");
      } else {
        const message = result?.error || 'Email veya şifre hatalı!';
        setErrorMessage(message);
        Alert.alert('Giriş Başarısız', message);
      }
    } catch (error) {
      console.error("Buton tıklama hatası:", error);
      setErrorMessage('Giriş sırasında beklenmeyen bir hata oluştu.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>TripSplitter</Text>
      
      <TextInput
        style={styles.input}
        placeholder="Email Adresi"
        placeholderTextColor="#aaa"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
      />
      
      <TextInput
        style={styles.input}
        placeholder="Şifre"
        placeholderTextColor="#aaa"
        secureTextEntry
        value={password}
        onChangeText={setPassword}
        autoCapitalize="none"
      />
      
      {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

      <TouchableOpacity
        style={[styles.button, loading && styles.buttonDisabled]}
        onPress={handleLogin}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>Giriş Yap</Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.registerLink}
        onPress={() => navigation.navigate('Register')}
        disabled={loading}
      >
        <Text style={styles.registerText}>Hesabın yok mu? Kayıt ol</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 25, backgroundColor: '#1a1a1a' },
  title: { fontSize: 32, fontWeight: 'bold', color: '#2d6a4f', marginBottom: 40, textAlign: 'center' },
  input: { backgroundColor: '#2d2d2d', color: '#fff', padding: 15, borderRadius: 10, marginBottom: 15, fontSize: 16 },
  button: { backgroundColor: '#2d6a4f', padding: 15, borderRadius: 10, alignItems: 'center', marginTop: 10 },
  buttonDisabled: { opacity: 0.65 },
  errorText: { color: '#ff8a8a', marginBottom: 4, textAlign: 'center', fontWeight: '600' },
  registerLink: { marginTop: 18, alignItems: 'center' },
  registerText: { color: '#8ee0bd', fontSize: 15, fontWeight: '600' },
  buttonText: { color: '#fff', fontWeight: 'bold', fontSize: 18 }
});

// En alttan temiz export:
export default LoginScreen;
