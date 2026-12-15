import { useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  TextInput, Switch, Alert, ActivityIndicator
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Feather } from '../components/PhosphorIcon';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '../theme.js';
import { apiFetch } from '../api/client';
import { useAuth } from '../contexts/AuthContext';

const NOTIFICATION_STORAGE_KEY = 'settings_notification_preferences';
const DEFAULT_NOTIFICATIONS = {
  expenseAdded: true,
  paymentReminder: true,
  friendRequests: true,
  groupUpdates: true,
  weeklySummary: false,
};

const NOTIFICATION_ITEMS = [
  { key: 'expenseAdded', title: 'Yeni harcama', subtitle: 'Gruplarına harcama eklendiğinde bildir' },
  { key: 'paymentReminder', title: 'Ödeme hatırlatmaları', subtitle: 'Borç/alacak zamanı yaklaşınca hatırlat' },
  { key: 'friendRequests', title: 'Arkadaş istekleri', subtitle: 'Yeni arkadaş isteği geldiğinde bildir' },
  { key: 'groupUpdates', title: 'Grup güncellemeleri', subtitle: 'Grup değişikliklerini takip et' },
  { key: 'weeklySummary', title: 'Haftalık özet', subtitle: 'Haftanın harcama özetini gönder' },
];

export default function SettingsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { user, updateUser } = useAuth();
  const userId = user?.id ?? user?.Id ?? user?.userId;
  const [name, setName] = useState(user?.name || user?.Name || '');
  const [username, setUsername] = useState(user?.username || user?.Username || '');
  const [notifications, setNotifications] = useState(DEFAULT_NOTIFICATIONS);
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    loadPreferences();
  }, []);

  const loadPreferences = async () => {
    try {
      const storedNotifications = await AsyncStorage.getItem(NOTIFICATION_STORAGE_KEY);

      if (storedNotifications) {
        setNotifications({ ...DEFAULT_NOTIFICATIONS, ...JSON.parse(storedNotifications) });
      }
    } catch (error) {
      console.log('Settings load error:', error);
    }
  };

  const toggleNotification = async (key) => {
    const nextPreferences = {
      ...notifications,
      [key]: !notifications[key],
    };

    setNotifications(nextPreferences);
    try {
      await AsyncStorage.setItem(NOTIFICATION_STORAGE_KEY, JSON.stringify(nextPreferences));
    } catch (error) {
      Alert.alert('Hata', 'Bildirim ayarı kaydedilemedi.');
    }
  };

  const saveProfile = async () => {
    const nextName = name.trim();
    const nextUsername = username.trim();

    if (!userId) {
      Alert.alert('Hata', 'Kullanıcı bilgisi bulunamadı.');
      return;
    }

    if (!nextName || !nextUsername) {
      Alert.alert('Eksik bilgi', 'Ad ve kullanıcı adı boş bırakılamaz.');
      return;
    }

    setSavingProfile(true);
    try {
      const data = await apiFetch(`/api/auth/user/${userId}/profile`, {
        method: 'PUT',
        body: {
          name: nextName,
          username: nextUsername,
        },
        errorMessage: 'Profil güncellenemedi.',
      });

      await updateUser(data.user);
      Alert.alert('Başarılı', 'Profil bilgilerin güncellendi.');
    } catch (error) {
      Alert.alert('Hata', error.message || 'Profil güncellenemedi.');
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity style={styles.headerButton} onPress={() => navigation.goBack()}>
          <Feather name="chevron-left" size={24} color={theme.text} />
        </TouchableOpacity>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>AYARLAR VE GİZLİLİK</Text>
          <Text style={styles.title}>Hesap, bildirim ve güvenlik</Text>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Feather name="user" size={18} color={theme.accent} />
            <Text style={styles.sectionTitle}>Profil bilgileri</Text>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Ad</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="Adını yaz"
              placeholderTextColor={theme.textDim}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Kullanıcı adı</Text>
            <View style={styles.usernameInputWrap}>
              <Text style={styles.atSign}>@</Text>
              <TextInput
                style={[styles.input, styles.usernameInput]}
                value={username}
                onChangeText={setUsername}
                placeholder="kullaniciadi"
                placeholderTextColor={theme.textDim}
                autoCapitalize="none"
              />
            </View>
          </View>

          <TouchableOpacity
            style={[styles.saveButton, savingProfile && styles.saveButtonDisabled]}
            activeOpacity={0.82}
            onPress={saveProfile}
            disabled={savingProfile}
          >
            {savingProfile ? (
              <ActivityIndicator color={theme.onAccent} />
            ) : (
              <>
                <Text style={styles.saveButtonText}>Değişiklikleri kaydet</Text>
                <Feather name="check" size={18} color={theme.onAccent} />
              </>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Feather name="bell" size={18} color={theme.accent} />
            <Text style={styles.sectionTitle}>Bildirim ayarları</Text>
          </View>

          {NOTIFICATION_ITEMS.map((item) => (
            <View key={item.key} style={styles.preferenceRow}>
              <View style={styles.preferenceCopy}>
                <Text style={styles.preferenceTitle}>{item.title}</Text>
                <Text style={styles.preferenceSubtitle}>{item.subtitle}</Text>
              </View>
              <Switch
                value={notifications[item.key]}
                onValueChange={() => toggleNotification(item.key)}
                trackColor={{ false: theme.borderStrong, true: theme.accent + '66' }}
                thumbColor={notifications[item.key] ? theme.accent : theme.textSub}
                ios_backgroundColor={theme.borderStrong}
              />
            </View>
          ))}
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Feather name="shield" size={18} color={theme.accent} />
            <Text style={styles.sectionTitle}>Gizlilik ve güvenlik</Text>
          </View>
          <View style={styles.privacyNotice}>
            <Feather name="eye-off" size={18} color={theme.accent} />
            <Text style={styles.privacyNoticeText}>
              IBAN bilgilerin yalnızca aynı grupta olduğun kişilere gösterilir.
            </Text>
          </View>
          <TouchableOpacity
            style={styles.linkRow}
            activeOpacity={0.78}
            onPress={() => Alert.alert('Şifre değiştirme', 'Şifre değiştirme akışını bir sonraki adımda buraya bağlayabiliriz.')}
          >
            <View>
              <Text style={styles.preferenceTitle}>Şifre değiştir</Text>
              <Text style={styles.preferenceSubtitle}>Hesabının güvenliğini güncel tut</Text>
            </View>
            <Feather name="chevron-right" size={19} color={theme.textDim} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.linkRow}
            activeOpacity={0.78}
            onPress={() => Alert.alert('Oturum güvenliği', 'Aktif oturumları yönetme özelliğini burada gösterebiliriz.')}
          >
            <View>
              <Text style={styles.preferenceTitle}>Oturum güvenliği</Text>
              <Text style={styles.preferenceSubtitle}>Cihazlarını ve açık oturumlarını yönet</Text>
            </View>
            <Feather name="chevron-right" size={19} color={theme.textDim} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.linkRow}
            activeOpacity={0.78}
            onPress={() => Alert.alert('Veri ve gizlilik', 'Veri dışa aktarma ve hesap silme tercihleri burada yer alacak.')}
          >
            <View>
              <Text style={styles.preferenceTitle}>Veri ve gizlilik</Text>
              <Text style={styles.preferenceSubtitle}>Verilerini dışa aktar veya hesap tercihlerini yönet</Text>
            </View>
            <Feather name="chevron-right" size={19} color={theme.textDim} />
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
    backgroundColor: theme.bg,
  },
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  headerCopy: {
    flex: 1,
  },
  eyebrow: {
    color: theme.textSub,
    fontSize: theme.type.xs,
    fontWeight: theme.weight.bold,
    letterSpacing: 1.3,
  },
  title: {
    color: theme.text,
    fontSize: theme.type.xxl,
    fontWeight: theme.weight.bold,
    marginTop: 3,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: 16,
    paddingBottom: 28,
    gap: 14,
  },
  section: {
    backgroundColor: theme.modal,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: theme.borderStrong,
    padding: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginBottom: 16,
  },
  sectionTitle: {
    color: theme.text,
    fontSize: theme.type.lg,
    fontWeight: theme.weight.bold,
  },
  field: {
    marginBottom: 14,
  },
  label: {
    color: theme.textSub,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.bold,
    marginBottom: 8,
  },
  input: {
    minHeight: 50,
    borderRadius: 15,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    color: theme.text,
    fontSize: theme.type.lg,
    fontWeight: theme.weight.medium,
    paddingHorizontal: 14,
  },
  usernameInputWrap: {
    position: 'relative',
  },
  atSign: {
    position: 'absolute',
    left: 14,
    top: 15,
    zIndex: 2,
    color: theme.accent,
    fontSize: theme.type.lg,
    fontWeight: theme.weight.bold,
  },
  usernameInput: {
    paddingLeft: 34,
  },
  saveButton: {
    minHeight: 52,
    borderRadius: 16,
    backgroundColor: theme.accent,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 9,
    marginTop: 2,
  },
  saveButtonDisabled: {
    opacity: 0.7,
  },
  saveButtonText: {
    color: theme.onAccent,
    fontSize: theme.type.lg,
    fontWeight: theme.weight.bold,
  },
  preferenceRow: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: theme.border,
    paddingVertical: 12,
  },
  preferenceCopy: {
    flex: 1,
    paddingRight: 14,
  },
  preferenceTitle: {
    color: theme.text,
    fontSize: theme.type.base,
    fontWeight: theme.weight.bold,
  },
  preferenceSubtitle: {
    color: theme.textSub,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.medium,
    marginTop: 4,
    lineHeight: 17,
  },
  privacyNotice: {
    minHeight: 58,
    borderRadius: 15,
    backgroundColor: theme.accentDim,
    borderWidth: 1,
    borderColor: theme.accent + '33',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    paddingVertical: 12,
    marginBottom: 2,
  },
  privacyNoticeText: {
    flex: 1,
    color: theme.text,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.bold,
    lineHeight: 18,
    marginLeft: 10,
  },
  linkRow: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: theme.border,
    paddingTop: 14,
  },
});
