import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { AuthButton, AuthError, AuthField, AuthFooterLink, AuthLayout } from '../components/AuthLayout';
import { normalizeEmail } from '../utils/validation';

export default function LoginScreen({ navigation }) {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleLogin = async () => {
    const normalizedEmail = normalizeEmail(email);
    const normalizedPassword = password.trim();
    setErrorMessage('');

    if (!normalizedEmail || !normalizedPassword) {
      setErrorMessage('E-posta ve şifreni girmelisin.');
      return;
    }

    setLoading(true);
    try {
      const result = await login(normalizedEmail, normalizedPassword);
      if (!result?.success) {
        setErrorMessage(result?.error || 'E-posta veya şifre hatalı.');
      }
      // Başarılıysa AuthNavigator ana ekrana geçer.
    } catch {
      setErrorMessage('Giriş sırasında beklenmeyen bir hata oluştu.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Tekrar hoş geldin"
      subtitle="Grup harcamalarını ve kimin kime borçlu olduğunu takip etmek için giriş yap."
      footer={
        <AuthFooterLink
          text="Hesabın yok mu?"
          linkText="Kayıt ol"
          onPress={() => navigation.navigate('Register')}
          disabled={loading}
        />
      }
    >
      <AuthField
        label="E-posta"
        placeholder="ornek@eposta.com"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
      />
      <AuthField
        label="Şifre"
        placeholder="Şifren"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={handleLogin}
      />

      <AuthError message={errorMessage} />
      <AuthButton label="Giriş yap" onPress={handleLogin} loading={loading} />
    </AuthLayout>
  );
}
