import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, Image,
  ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from './PhosphorIcon';
import { theme } from '../theme.js';

const { type, weight, space, radius } = theme;
const logo = require('../../assets/icon.png');

/** Giriş ve kayıt ekranlarının ortak iskeleti: logo, başlık, form, alt bağlantı. */
export function AuthLayout({ title, subtitle, children, footer }) {
  const insets = useSafeAreaInsets();

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <LinearGradient
        colors={[theme.accentBg, theme.bg]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 0.55 }}
        style={StyleSheet.absoluteFill}
      />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + space.xxxl, paddingBottom: insets.bottom + space.xxl }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Image source={logo} style={styles.logo} />
          <Text style={styles.brand}>TripSplitter</Text>
          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>

        <View style={styles.form}>{children}</View>

        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Etiketli metin alanı; şifre alanlarında göster/gizle düğmesi vardır. */
export function AuthField({ label, hint, secureTextEntry, ...inputProps }) {
  const [hidden, setHidden] = useState(Boolean(secureTextEntry));

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.inputWrap}>
        <TextInput
          style={styles.input}
          placeholderTextColor={theme.textDim}
          secureTextEntry={hidden}
          autoCorrect={false}
          {...inputProps}
        />
        {secureTextEntry && (
          <TouchableOpacity
            style={styles.eye}
            onPress={() => setHidden(value => !value)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityLabel={hidden ? 'Şifreyi göster' : 'Şifreyi gizle'}
          >
            <Feather name={hidden ? 'eye-off' : 'eye'} size={18} color={theme.textSub} />
          </TouchableOpacity>
        )}
      </View>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function AuthButton({ label, onPress, loading }) {
  return (
    <TouchableOpacity
      style={[styles.button, loading && styles.buttonDisabled]}
      onPress={onPress}
      disabled={loading}
      activeOpacity={0.85}
    >
      {loading
        ? <ActivityIndicator color={theme.onAccent} />
        : <Text style={styles.buttonText}>{label}</Text>}
    </TouchableOpacity>
  );
}

export function AuthError({ message }) {
  if (!message) return null;
  return (
    <View style={styles.error}>
      <Feather name="alert-circle" size={16} color={theme.red} />
      <Text style={styles.errorText}>{message}</Text>
    </View>
  );
}

export function AuthFooterLink({ text, linkText, onPress, disabled }) {
  return (
    <View style={styles.footerRow}>
      <Text style={styles.footerText}>{text}</Text>
      <TouchableOpacity onPress={onPress} disabled={disabled} hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}>
        <Text style={styles.footerLink}>{linkText}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.bg },
  scroll: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: space.xxl },
  header: { alignItems: 'center', marginBottom: space.xxxl },
  logo: { width: 72, height: 72, borderRadius: radius.xl, marginBottom: space.md },
  brand: {
    color: theme.accent,
    fontSize: type.sm,
    fontWeight: weight.bold,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  title: { color: theme.text, fontSize: type.h1, fontWeight: weight.bold, marginTop: space.sm, textAlign: 'center' },
  subtitle: {
    color: theme.textSub,
    fontSize: type.base,
    fontWeight: weight.regular,
    marginTop: space.sm,
    textAlign: 'center',
    lineHeight: 20,
  },
  form: { width: '100%' },
  field: { marginBottom: space.lg },
  label: { color: theme.text, fontSize: type.md, fontWeight: weight.medium, marginBottom: space.sm },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: theme.border,
  },
  input: {
    flex: 1,
    color: theme.text,
    fontSize: type.lg,
    fontWeight: weight.regular,
    paddingHorizontal: space.lg,
    paddingVertical: space.lg,
  },
  eye: { paddingHorizontal: space.lg },
  hint: { color: theme.textSub, fontSize: type.xs, fontWeight: weight.regular, marginTop: space.xs },
  button: {
    minHeight: 52,
    borderRadius: radius.lg,
    backgroundColor: theme.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: space.sm,
  },
  buttonDisabled: { opacity: 0.65 },
  buttonText: { color: theme.onAccent, fontSize: type.lg, fontWeight: weight.bold },
  error: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginBottom: space.md,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: theme.redGlow,
  },
  errorText: { flex: 1, color: theme.red, fontSize: type.md, fontWeight: weight.medium },
  footer: { marginTop: space.xxl },
  footerRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: space.xs },
  footerText: { color: theme.textSub, fontSize: type.base, fontWeight: weight.regular },
  footerLink: { color: theme.accent, fontSize: type.base, fontWeight: weight.bold },
});
