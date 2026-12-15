import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { AuthButton, AuthError, AuthField, AuthFooterLink, AuthLayout } from '../components/AuthLayout';
import { PASSWORD_RULE_TEXT, isValidEmail, normalizeEmail, validatePassword } from '../utils/validation';

export default function RegisterScreen({ navigation }) {
  const { register } = useAuth();
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleRegister = async () => {
    setErrorMessage('');

    const normalizedName = name.trim();
    const normalizedUsername = username.trim();
    const normalizedEmail = normalizeEmail(email);
    const normalizedPassword = password.trim();

    if (!normalizedName || !normalizedUsername || !normalizedEmail || !normalizedPassword || !confirmPassword.trim()) {
      setErrorMessage('Tüm alanları doldurmalısın.');
      return;
    }

    if (!isValidEmail(normalizedEmail)) {
      setErrorMessage('Geçerli bir e-posta adresi gir.');
      return;
    }

    const passwordError = validatePassword(normalizedPassword);
    if (passwordError) {
      setErrorMessage(passwordError);
      return;
    }

    if (normalizedPassword !== confirmPassword.trim()) {
      setErrorMessage('Şifreler eşleşmiyor.');
      return;
    }

    setLoading(true);
    try {
      const result = await register(normalizedUsername, normalizedPassword, normalizedEmail, normalizedName);
      if (!result?.success) {
        setErrorMessage(result?.error || 'Kayıt yapılamadı.');
      }
      // Başarılıysa AuthNavigator ana ekrana geçer.
    } catch {
      setErrorMessage('Kayıt sırasında beklenmeyen bir hata oluştu.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Hesap oluştur"
      subtitle="Arkadaşlarınla harcamaları bölüşmeye birkaç saniyede başla."
      footer={
        <AuthFooterLink
          text="Zaten hesabın var mı?"
          linkText="Giriş yap"
          onPress={() => navigation.navigate('Login')}
          disabled={loading}
        />
      }
    >
      <AuthField
        label="Ad soyad"
        placeholder="Adın ve soyadın"
        value={name}
        onChangeText={setName}
        autoCapitalize="words"
        textContentType="name"
      />
      <AuthField
        label="Kullanıcı adı"
        placeholder="kullaniciadi"
        hint="Arkadaşların seni bu adla bulur."
        value={username}
        onChangeText={setUsername}
        autoCapitalize="none"
        textContentType="username"
      />
      <AuthField
        label="E-posta"
        placeholder="ornek@eposta.com"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
      />
      <AuthField
        label="Şifre"
        placeholder="Şifren"
        hint={PASSWORD_RULE_TEXT}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        textContentType="newPassword"
      />
      <AuthField
        label="Şifre tekrar"
        placeholder="Şifreni tekrar gir"
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        secureTextEntry
        autoCapitalize="none"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={handleRegister}
      />

      <AuthError message={errorMessage} />
      <AuthButton label="Kayıt ol" onPress={handleRegister} loading={loading} />
    </AuthLayout>
  );
}
