import { useEffect, useMemo, useState } from 'react';
import { Alert, Modal, Share, Switch, View, Text, ScrollView, TouchableOpacity, StyleSheet, TextInput } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather, MaterialCommunityIcons } from '../components/PhosphorIcon';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import { theme } from '../theme.js';
import { AUTH_API_URL, EXPENSES_API_URL, SPLIT_API_URL } from '../api/config';

const emptyIbans = ['', '', ''];
const defaultNotificationPreferences = {
  debtAdded: true,
  paymentRequests: true,
  groupExpenses: true,
};

const notificationOptions = [
  {
    key: 'debtAdded',
    title: 'Bana borç eklendiğinde',
    description: 'Biri senin adına ödeme veya borç eklediğinde haber ver.',
    icon: 'bell',
  },
  {
    key: 'paymentRequests',
    title: 'Ödeme isteği geldiğinde',
    description: 'Birinden ödeme talebi geldiğinde bildirim gönder.',
    icon: 'send',
  },
  {
    key: 'groupExpenses',
    title: 'Grup harcaması eklendiğinde',
    description: 'Dahil olduğun gruplarda yeni harcama olduğunda bildir.',
    icon: 'users',
  },
];

const BadgeIcon = ({ badge, size = 18 }) => {
  const iconName = badge.icon || 'award';
  const iconColor = badge.color || theme.accent;

  if (badge.iconSet === 'MaterialCommunityIcons') {
    return <MaterialCommunityIcons name={iconName} size={size} color={iconColor} />;
  }

  return <Feather name={iconName} size={size} color={iconColor} />;
};

export default function AccountScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { user, token, logout } = useAuth();
  const [ibans, setIbans] = useState(emptyIbans);
  const [savedState, setSavedState] = useState('idle');
  const [copiedIndex, setCopiedIndex] = useState(null);
  const [notificationPreferences, setNotificationPreferences] = useState(defaultNotificationPreferences);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [profileStats, setProfileStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [profileBadges, setProfileBadges] = useState([]);
  const [badgesLoading, setBadgesLoading] = useState(true);

  const initials = useMemo(() => {
    const source = user?.name || user?.username || user?.email || 'Kullanıcı';
    return source
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map(part => part[0]?.toUpperCase())
      .join('') || 'K';
  }, [user]);

  const displayName = user?.name || 'Kullanıcı';
  const username = user?.username ? `@${user.username}` : '@profil';
  const email = user?.email || 'Email bilgisi yok';
  const primaryIban = useMemo(() => ibans.find((iban) => iban.trim()) || '', [ibans]);
  const monthlyTotal = Number(profileStats?.monthlyTotal || 0);
  const topCategoryName = profileStats?.topCategory?.name || 'Henüz yok';
  const activeGroupName = profileStats?.activeGroup?.name || 'Henüz yok';
  const totalExpenses = profileStats?.totalExpenses || 0;
  const wrappedMood = monthlyTotal > 0
    ? monthlyTotal >= 5000
      ? 'Büyük oynayan'
      : monthlyTotal >= 1500
        ? 'Sosyal harcamacı'
        : 'Dengeli takipçi'
    : 'Yeni sezon başlıyor';
  const userStorageKey = useMemo(() => user?.id || user?.email || user?.username || 'local', [user]);
  const ibanStorageKey = useMemo(() => `profile_ibans_${userStorageKey}`, [userStorageKey]);
  const notificationStorageKey = useMemo(() => (
    `profile_notification_preferences_${userStorageKey}`
  ), [userStorageKey]);

  useEffect(() => {
    let isMounted = true;

    const loadIbans = async () => {
      try {
        const storedIbans = await AsyncStorage.getItem(ibanStorageKey);
        if (!isMounted) return;

        if (storedIbans) {
          const parsedIbans = JSON.parse(storedIbans);
          setIbans([...emptyIbans].map((_, index) => parsedIbans[index] || ''));
        } else {
          setIbans(emptyIbans);
        }
      } catch (error) {
        console.log('IBAN load error:', error);
      }
    };

    loadIbans();

    return () => {
      isMounted = false;
    };
  }, [ibanStorageKey]);

  useEffect(() => {
    let isMounted = true;

    const loadNotificationPreferences = async () => {
      try {
        const storedPreferences = await AsyncStorage.getItem(notificationStorageKey);
        if (!isMounted) return;

        if (storedPreferences) {
          setNotificationPreferences({
            ...defaultNotificationPreferences,
            ...JSON.parse(storedPreferences),
          });
        } else {
          setNotificationPreferences(defaultNotificationPreferences);
        }
      } catch (error) {
        console.log('Notification preferences load error:', error);
      }
    };

    loadNotificationPreferences();

    return () => {
      isMounted = false;
    };
  }, [notificationStorageKey]);

  useEffect(() => {
    let isMounted = true;

    const loadProfileStats = async () => {
      if (!user?.id) {
        setProfileStats(null);
        setStatsLoading(false);
        return;
      }

      try {
        setStatsLoading(true);
        const response = await fetch(`${EXPENSES_API_URL}/user/${user.id}/stats`);
        if (!response.ok) throw new Error('İstatistikler yüklenemedi');

        const data = await response.json();
        if (isMounted) setProfileStats(data);
      } catch (error) {
        console.log('Profile stats load error:', error);
        if (isMounted) setProfileStats(null);
      } finally {
        if (isMounted) setStatsLoading(false);
      }
    };

    loadProfileStats();

    return () => {
      isMounted = false;
    };
  }, [user?.id]);

  useEffect(() => {
    let isMounted = true;

    const loadProfileBadges = async () => {
      const userId = user?.id ?? user?.Id ?? user?.userId;
      if (!userId) {
        setProfileBadges([]);
        setBadgesLoading(false);
        return;
      }

      try {
        setBadgesLoading(true);
        const response = await fetch(`${SPLIT_API_URL}/users/${userId}/badges`);
        if (!response.ok) throw new Error('Rozetler yüklenemedi');

        const data = await response.json();
        if (isMounted) setProfileBadges(Array.isArray(data?.badges) ? data.badges : []);
      } catch (error) {
        console.log('Profile badges load error:', error);
        if (isMounted) setProfileBadges([]);
      } finally {
        if (isMounted) setBadgesLoading(false);
      }
    };

    loadProfileBadges();

    return () => {
      isMounted = false;
    };
  }, [user?.id, user?.Id, user?.userId]);

  useEffect(() => {
    if (savedState !== 'saved') return;

    const timer = setTimeout(() => setSavedState('idle'), 1600);
    return () => clearTimeout(timer);
  }, [savedState]);

  useEffect(() => {
    if (copiedIndex === null) return;

    const timer = setTimeout(() => setCopiedIndex(null), 1600);
    return () => clearTimeout(timer);
  }, [copiedIndex]);

  const handleLogout = async () => {
    await logout();
  };

  const formatIban = (value) => {
    return value
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase()
      .slice(0, 34)
      .replace(/(.{4})/g, '$1 ')
      .trim();
  };

  const handleIbanChange = async (index, value) => {
    const nextIbans = ibans.map((iban, currentIndex) => (
      currentIndex === index ? formatIban(value) : iban
    ));

    setIbans(nextIbans);
    setSavedState('saving');

    try {
      await AsyncStorage.setItem(ibanStorageKey, JSON.stringify(nextIbans));
      setSavedState('saved');
    } catch (error) {
      console.log('IBAN save error:', error);
      setSavedState('error');
    }
  };

  const handleCopyIban = async (index) => {
    const iban = ibans[index]?.trim();
    if (!iban) return;

    const compactIban = iban.replace(/\s/g, '');

    try {
      const clipboard = globalThis.navigator?.clipboard;
      if (!clipboard?.writeText) {
        Alert.alert('Kopyalama hazır değil', 'Bu cihazda pano erişimi için native clipboard desteği eklenmeli.');
        return;
      }

      await clipboard.writeText(compactIban);
      setCopiedIndex(index);
    } catch (error) {
      console.log('IBAN copy error:', error);
      Alert.alert('Kopyalanamadı', 'IBAN kopyalanırken bir sorun oluştu.');
    }
  };

  const handleShareProfile = async () => {
    const shareLines = [
      displayName,
      username,
      primaryIban ? `IBAN: ${primaryIban.replace(/\s/g, '')}` : null,
      primaryIban ? 'Not: IBAN yalnızca aynı grupta yer alan kişilerle kullanılmalıdır.' : null,
    ].filter(Boolean);

    try {
      await Share.share({
        title: 'Profilimi paylaş',
        message: shareLines.join('\n'),
      });
    } catch (error) {
      console.log('Profile share error:', error);
      Alert.alert('Paylaşılamadı', 'Profil kartı paylaşılırken bir sorun oluştu.');
    }
  };

  const handleToggleNotification = async (key) => {
    const nextPreferences = {
      ...notificationPreferences,
      [key]: !notificationPreferences[key],
    };

    setNotificationPreferences(nextPreferences);

    try {
      await AsyncStorage.setItem(notificationStorageKey, JSON.stringify(nextPreferences));
    } catch (error) {
      console.log('Notification preferences save error:', error);
      Alert.alert('Kaydedilemedi', 'Bildirim tercihi kaydedilirken bir sorun oluştu.');
    }
  };

  const formatCurrency = (value) => {
    const numericValue = Number(value || 0);
    return `₺${numericValue.toFixed(2)}`;
  };

  const closePasswordModal = (force = false) => {
    if (passwordSaving && !force) return;
    setShowPasswordModal(false);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
  };

  const handleChangePassword = async () => {
    const normalizedCurrentPassword = currentPassword.trim();
    const normalizedNewPassword = newPassword.trim();
    const normalizedConfirmPassword = confirmPassword.trim();

    if (!normalizedCurrentPassword || !normalizedNewPassword || !normalizedConfirmPassword) {
      Alert.alert('Eksik bilgi', 'Tüm şifre alanlarını doldurmalısın.');
      return;
    }

    if (normalizedNewPassword.length < 6) {
      Alert.alert('Kısa şifre', 'Yeni şifre en az 6 karakter olmalı.');
      return;
    }

    if (normalizedNewPassword !== normalizedConfirmPassword) {
      Alert.alert('Şifreler eşleşmiyor', 'Yeni şifre ve tekrar alanı aynı olmalı.');
      return;
    }

    setPasswordSaving(true);

    try {
      const response = await fetch(`${AUTH_API_URL}/change-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          currentPassword: normalizedCurrentPassword,
          newPassword: normalizedNewPassword,
        }),
      });

      const contentType = response.headers.get('content-type') ?? '';
      const data = contentType.includes('application/json') ? await response.json() : null;

      if (!response.ok) {
        throw new Error(data?.message || 'Şifre değiştirilemedi');
      }

      closePasswordModal(true);
      Alert.alert('Başarılı', 'Şifren güncellendi.');
    } catch (error) {
      Alert.alert('Hata', error.message || 'Şifre değiştirilirken bir sorun oluştu.');
    } finally {
      setPasswordSaving(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <LinearGradient
        colors={['#04251a', '#08704c', '#0ea66b']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.hero, { paddingTop: insets.top + 8 }]}
      >
        <View style={styles.heroTop}>
          <TouchableOpacity style={styles.iconButton} onPress={() => navigation.goBack()}>
            <Feather name="chevron-left" size={22} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.heroTitle}>Profilim</Text>
          <View style={styles.iconButtonPlaceholder} />
        </View>

        <View style={styles.avatarWrap}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <View style={styles.statusDot} />
        </View>

        <Text style={styles.name}>{displayName}</Text>
        <Text style={styles.username}>{username}</Text>
      </LinearGradient>

      <View style={styles.shareSection}>
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Profil Kartı</Text>
            <Text style={styles.sectionSub}>Ödeme bilgilerini tek dokunuşla paylaş</Text>
          </View>
          <TouchableOpacity style={styles.shareButton} activeOpacity={0.78} onPress={handleShareProfile}>
            <Feather name="share-2" size={16} color="#fff" />
            <Text style={styles.shareButtonText}>Paylaş</Text>
          </TouchableOpacity>
        </View>

        <LinearGradient
          colors={['#0f2f22', '#10251d', '#08110d']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.profileShareCard}
        >
          <View style={styles.shareAvatar}>
            <Text style={styles.shareAvatarText}>{initials}</Text>
          </View>
          <View style={styles.shareCopy}>
            <Text style={styles.shareName}>{displayName}</Text>
            <Text style={styles.shareUsername}>{username}</Text>
            <View style={styles.shareIbanRow}>
              <Feather name="credit-card" size={14} color={theme.accent} />
              <Text style={styles.shareIbanText} numberOfLines={1}>
                {primaryIban || 'IBAN eklendiğinde burada görünür'}
              </Text>
            </View>
          </View>
        </LinearGradient>
      </View>

      <View style={styles.panel}>
        <View style={styles.infoRow}>
          <View style={styles.infoIcon}>
            <Feather name="mail" size={20} color={theme.accent} />
          </View>
          <View style={styles.infoCopy}>
            <Text style={styles.infoLabel}>E-posta</Text>
            <Text style={styles.infoValue}>{email}</Text>
          </View>
        </View>

        <View style={styles.infoRow}>
          <View style={styles.infoIcon}>
            <Feather name="user" size={20} color={theme.accent} />
          </View>
          <View style={styles.infoCopy}>
            <Text style={styles.infoLabel}>Kullanıcı adı</Text>
            <Text style={styles.infoValue}>{username}</Text>
          </View>
        </View>

        <View style={styles.infoRow}>
          <View style={styles.infoIcon}>
            <Feather name="shield" size={20} color={theme.accent} />
          </View>
          <View style={styles.infoCopy}>
            <Text style={styles.infoLabel}>Oturum</Text>
            <Text style={styles.infoValue}>Aktif</Text>
          </View>
        </View>
      </View>

      <View style={styles.ibanSection}>
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>IBAN Hesaplarım</Text>
            <Text style={styles.sectionSub}>Borç ödemeleri için paylaşılacak hesaplar</Text>
          </View>
          <View style={[
            styles.saveBadge,
            savedState === 'error' && styles.saveBadgeError
          ]}>
            <Feather
              name={savedState === 'error' ? 'alert-circle' : 'check-circle'}
              size={14}
              color={savedState === 'error' ? theme.red : theme.accent}
            />
            <Text style={[
              styles.saveBadgeText,
              savedState === 'error' && styles.saveBadgeTextError
            ]}>
              {savedState === 'saving'
                ? 'Kaydediliyor'
                : savedState === 'saved'
                  ? 'Kaydedildi'
                  : savedState === 'error'
                    ? 'Hata'
                    : 'Hazır'}
            </Text>
          </View>
        </View>

        {ibans.map((iban, index) => (
          <View key={`iban-${index}`} style={styles.ibanCard}>
            <View style={styles.ibanIcon}>
              <Feather name="credit-card" size={20} color={theme.accent} />
            </View>
            <View style={styles.ibanBody}>
              <Text style={styles.ibanLabel}>IBAN {index + 1}</Text>
              <TextInput
                value={iban}
                onChangeText={(value) => handleIbanChange(index, value)}
                placeholder="TR00 0000 0000 0000 0000 0000 00"
                placeholderTextColor={theme.textDim}
                autoCapitalize="characters"
                autoCorrect={false}
                keyboardType="default"
                style={styles.ibanInput}
              />
            </View>
            <TouchableOpacity
              style={[
                styles.copyButton,
                !iban && styles.copyButtonDisabled,
                copiedIndex === index && styles.copyButtonActive
              ]}
              activeOpacity={iban ? 0.75 : 1}
              onPress={() => handleCopyIban(index)}
              disabled={!iban}
            >
              <Feather
                name={copiedIndex === index ? 'check' : 'copy'}
                size={18}
                color={iban ? '#fff' : theme.textDim}
              />
              <Text style={[
                styles.copyButtonText,
                !iban && styles.copyButtonTextDisabled
              ]}>
                {copiedIndex === index ? 'Kopyalandı' : 'Kopyala'}
              </Text>
            </TouchableOpacity>
          </View>
        ))}

        <View style={styles.ibanVisibilityNotice}>
          <View style={styles.ibanVisibilityIcon}>
            <Feather name="shield" size={18} color={theme.accent} />
          </View>
          <View style={styles.ibanVisibilityCopy}>
            <Text style={styles.ibanVisibilityTitle}>Güvenli görünürlük</Text>
            <Text style={styles.ibanVisibilityText}>
              IBAN bilgilerin yalnızca seninle aynı grupta yer alan kişilere gösterilir.
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.statsSection}>
        <LinearGradient
          colors={['#062f22', '#0b1713', '#111111']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.wrappedCard}
        >
          <View style={styles.wrappedTopRow}>
            <View style={styles.wrappedBadge}>
              <Feather name="zap" size={14} color="#07110d" />
              <Text style={styles.wrappedBadgeText}>Split Wrapped</Text>
            </View>
            <Text style={styles.wrappedYear}>2026</Text>
          </View>

          <Text style={styles.wrappedTitle}>
            {statsLoading ? 'Özetin hazırlanıyor' : wrappedMood}
          </Text>
          <Text style={styles.wrappedSubtitle}>
            {statsLoading
              ? 'Harcama ritmin hesaplanıyor.'
              : totalExpenses > 0
                ? `Bu ay finansal karakterin ${formatCurrency(monthlyTotal)} ile kendini gösterdi.`
                : 'İlk harcamanı eklediğinde burada küçük bir hikaye oluşacak.'}
          </Text>

          <View style={styles.wrappedHeroMetric}>
            <Text style={styles.wrappedMetricLabel}>Bu ay sahnede</Text>
            <Text style={styles.wrappedMetricValue}>
              {statsLoading ? '...' : formatCurrency(monthlyTotal)}
            </Text>
          </View>

          <View style={styles.wrappedInsightRow}>
            <View style={styles.wrappedInsight}>
              <View style={styles.wrappedInsightIcon}>
                <Feather name="tag" size={17} color={theme.accent} />
              </View>
              <Text style={styles.wrappedInsightLabel}>Favori kategori</Text>
              <Text style={styles.wrappedInsightValue} numberOfLines={1}>
                {statsLoading ? '...' : topCategoryName}
              </Text>
            </View>

            <View style={styles.wrappedInsight}>
              <View style={styles.wrappedInsightIcon}>
                <Feather name="users" size={17} color={theme.accent} />
              </View>
              <Text style={styles.wrappedInsightLabel}>En aktif grup</Text>
              <Text style={styles.wrappedInsightValue} numberOfLines={1}>
                {statsLoading ? '...' : activeGroupName}
              </Text>
            </View>
          </View>

          <View style={styles.wrappedFooter}>
            <Feather name="bar-chart-2" size={15} color="rgba(255,255,255,0.72)" />
            <Text style={styles.wrappedFooterText}>
              {statsLoading ? 'Veriler toplanıyor' : `${totalExpenses} harcama kaydı bu hikayeyi oluşturdu`}
            </Text>
          </View>
        </LinearGradient>
      </View>

      <View style={styles.profileBadgesSection}>
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Haftalık Rozetlerim</Text>
            <Text style={styles.sectionSub}>Aynı gruplardaki haftalık performansın</Text>
          </View>
        </View>

        {badgesLoading ? (
          <View style={styles.profileBadgeEmpty}>
            <Text style={styles.profileBadgeEmptyText}>Rozetler toplanıyor...</Text>
          </View>
        ) : profileBadges.length === 0 ? (
          <View style={styles.profileBadgeEmpty}>
            <Feather name="award" size={22} color={theme.textDim} />
            <Text style={styles.profileBadgeEmptyText}>Bu hafta henüz rozet yok</Text>
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.profileBadgeList}>
            {profileBadges.map((badge) => (
              <View key={`${badge.groupId}-${badge.key}`} style={styles.profileBadgeCard}>
                <View style={[
                  styles.profileBadgeIcon,
                  {
                    backgroundColor: `${badge.color || theme.accent}22`,
                    borderColor: `${badge.color || theme.accent}55`,
                  }
                ]}>
                  <BadgeIcon badge={badge} />
                </View>
                <Text style={styles.profileBadgeTitle}>{badge.title}</Text>
                <Text style={styles.profileBadgeGroup} numberOfLines={1}>{badge.groupName}</Text>
                <Text style={styles.profileBadgeAmount}>₺{Number(badge.amount || 0).toFixed(2)}</Text>
              </View>
            ))}
          </ScrollView>
        )}
      </View>

      <View style={styles.notificationSection}>
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Bildirim Tercihleri</Text>
            <Text style={styles.sectionSub}>Hangi hareketlerde haber almak istediğini seç</Text>
          </View>
        </View>

        {notificationOptions.map((option) => (
          <View key={option.key} style={styles.preferenceRow}>
            <View style={styles.preferenceIcon}>
              <Feather name={option.icon} size={18} color={theme.accent} />
            </View>
            <View style={styles.preferenceCopy}>
              <Text style={styles.preferenceTitle}>{option.title}</Text>
              <Text style={styles.preferenceDescription}>{option.description}</Text>
            </View>
            <Switch
              value={notificationPreferences[option.key]}
              onValueChange={() => handleToggleNotification(option.key)}
              trackColor={{ false: theme.border, true: theme.accent + '66' }}
              thumbColor={notificationPreferences[option.key] ? theme.accent : theme.textSub}
              ios_backgroundColor={theme.border}
            />
          </View>
        ))}
      </View>

      <View style={styles.securitySection}>
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Hesap Güvenliği</Text>
            <Text style={styles.sectionSub}>Oturum ve şifre ayarlarını yönet</Text>
          </View>
        </View>

        <View style={styles.securityStatusCard}>
          <View style={styles.securityStatusIcon}>
            <Feather name="shield" size={20} color={theme.accent} />
          </View>
          <View style={styles.securityStatusCopy}>
            <Text style={styles.securityStatusTitle}>Aktif oturum</Text>
            <Text style={styles.securityStatusText}>Bu cihazda hesabına giriş yapılmış durumda.</Text>
          </View>
          <View style={styles.sessionBadge}>
            <Text style={styles.sessionBadgeText}>Aktif</Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.securityAction}
          activeOpacity={0.78}
          onPress={() => setShowPasswordModal(true)}
        >
          <View style={styles.securityActionIcon}>
            <Feather name="key" size={18} color={theme.accent} />
          </View>
          <View style={styles.securityActionCopy}>
            <Text style={styles.securityActionTitle}>Şifre değiştir</Text>
            <Text style={styles.securityActionText}>Mevcut şifreni doğrulayarak yeni şifre belirle.</Text>
          </View>
          <Feather name="chevron-right" size={20} color={theme.textSub} />
        </TouchableOpacity>
      </View>

      <TouchableOpacity style={styles.logoutButton} activeOpacity={0.8} onPress={handleLogout}>
        <Feather name="log-out" size={20} color="#fff" />
        <Text style={styles.logoutText}>Çıkış Yap</Text>
      </TouchableOpacity>

      <Modal
        visible={showPasswordModal}
        transparent
        animationType="fade"
        onRequestClose={closePasswordModal}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.passwordModal}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Şifre değiştir</Text>
                <Text style={styles.modalSub}>Hesabını güvende tutmak için güçlü bir şifre seç.</Text>
              </View>
              <TouchableOpacity style={styles.modalCloseButton} onPress={closePasswordModal}>
                <Feather name="x" size={20} color={theme.text} />
              </TouchableOpacity>
            </View>

            <View style={styles.passwordField}>
              <Text style={styles.passwordLabel}>Mevcut şifre</Text>
              <TextInput
                value={currentPassword}
                onChangeText={setCurrentPassword}
                placeholder="Mevcut şifren"
                placeholderTextColor={theme.textDim}
                secureTextEntry
                style={styles.passwordInput}
              />
            </View>

            <View style={styles.passwordField}>
              <Text style={styles.passwordLabel}>Yeni şifre</Text>
              <TextInput
                value={newPassword}
                onChangeText={setNewPassword}
                placeholder="En az 6 karakter"
                placeholderTextColor={theme.textDim}
                secureTextEntry
                style={styles.passwordInput}
              />
            </View>

            <View style={styles.passwordField}>
              <Text style={styles.passwordLabel}>Yeni şifre tekrar</Text>
              <TextInput
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="Yeni şifreni tekrar yaz"
                placeholderTextColor={theme.textDim}
                secureTextEntry
                style={styles.passwordInput}
              />
            </View>

            <TouchableOpacity
              style={[styles.passwordSaveButton, passwordSaving && styles.passwordSaveButtonDisabled]}
              activeOpacity={0.82}
              onPress={handleChangePassword}
              disabled={passwordSaving}
            >
              <Text style={styles.passwordSaveText}>
                {passwordSaving ? 'Kaydediliyor' : 'Şifreyi Güncelle'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.bg,
  },
  content: {
    paddingBottom: 28,
  },
  hero: {
    paddingHorizontal: 20,
    paddingBottom: 34,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    shadowColor: '#08704c',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.24,
    shadowRadius: 18,
    elevation: 10,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonPlaceholder: {
    width: 38,
    height: 38,
  },
  heroTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '800',
  },
  avatarWrap: {
    alignSelf: 'center',
    position: 'relative',
    marginBottom: 14,
  },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: 'rgba(17,17,17,0.34)',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#fff',
    fontSize: 34,
    fontWeight: '900',
  },
  statusDot: {
    position: 'absolute',
    bottom: 8,
    right: 6,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#52ffb8',
    borderWidth: 3,
    borderColor: '#063826',
  },
  name: {
    color: '#fff',
    fontSize: 26,
    fontWeight: '900',
    textAlign: 'center',
  },
  username: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 4,
  },
  shareSection: {
    marginHorizontal: 20,
    marginTop: 16,
    backgroundColor: theme.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 16,
  },
  shareButton: {
    minHeight: 34,
    borderRadius: 17,
    backgroundColor: theme.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 12,
  },
  shareButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '900',
  },
  profileShareCard: {
    minHeight: 116,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    overflow: 'hidden',
  },
  shareAvatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: 'rgba(0, 193, 124, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(0, 193, 124, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  shareAvatarText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '900',
  },
  shareCopy: {
    flex: 1,
    minWidth: 0,
  },
  shareName: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '900',
  },
  shareUsername: {
    color: 'rgba(255,255,255,0.62)',
    fontSize: 13,
    fontWeight: '800',
    marginTop: 3,
  },
  shareIbanRow: {
    minHeight: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.07)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    marginTop: 10,
  },
  shareIbanText: {
    flex: 1,
    color: 'rgba(255,255,255,0.86)',
    fontSize: 12,
    fontWeight: '800',
  },
  panel: {
    marginHorizontal: 20,
    marginTop: 22,
    backgroundColor: theme.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: theme.border,
    overflow: 'hidden',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  infoIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: theme.accent + '22',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  infoCopy: {
    flex: 1,
  },
  infoLabel: {
    color: theme.textSub,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 3,
  },
  infoValue: {
    color: theme.text,
    fontSize: 15,
    fontWeight: '700',
  },
  ibanSection: {
    marginHorizontal: 20,
    marginTop: 16,
    backgroundColor: theme.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 14,
  },
  sectionTitle: {
    color: theme.text,
    fontSize: 17,
    fontWeight: '900',
  },
  sectionSub: {
    color: theme.textSub,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
  },
  saveBadge: {
    minHeight: 30,
    paddingHorizontal: 10,
    borderRadius: 15,
    backgroundColor: theme.accentDim,
    borderWidth: 1,
    borderColor: theme.accent + '33',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  saveBadgeError: {
    backgroundColor: theme.redGlow,
    borderColor: theme.red + '33',
  },
  saveBadgeText: {
    color: theme.accent,
    fontSize: 11,
    fontWeight: '800',
  },
  saveBadgeTextError: {
    color: theme.red,
  },
  ibanCard: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 72,
    borderRadius: 18,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    paddingHorizontal: 12,
    marginTop: 10,
  },
  ibanIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: theme.accent + '1f',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  ibanBody: {
    flex: 1,
    minWidth: 0,
  },
  ibanLabel: {
    color: theme.textSub,
    fontSize: 11,
    fontWeight: '800',
    marginBottom: 4,
  },
  ibanInput: {
    minHeight: 32,
    color: theme.text,
    fontSize: 15,
    fontWeight: '800',
    padding: 0,
    letterSpacing: 0,
  },
  copyButton: {
    minWidth: 88,
    height: 38,
    borderRadius: 19,
    backgroundColor: theme.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
    marginLeft: 10,
  },
  copyButtonActive: {
    backgroundColor: theme.accentDark,
  },
  copyButtonDisabled: {
    backgroundColor: theme.border,
  },
  copyButtonText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '900',
  },
  copyButtonTextDisabled: {
    color: theme.textDim,
  },
  notificationSection: {
    marginHorizontal: 20,
    marginTop: 16,
    backgroundColor: theme.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 16,
  },
  preferenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 74,
    borderRadius: 18,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    paddingHorizontal: 12,
    marginTop: 10,
  },
  preferenceIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.accent + '1f',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  preferenceCopy: {
    flex: 1,
    minWidth: 0,
    paddingRight: 12,
  },
  preferenceTitle: {
    color: theme.text,
    fontSize: 14,
    fontWeight: '900',
  },
  preferenceDescription: {
    color: theme.textSub,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    marginTop: 3,
  },
  ibanVisibilityNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 68,
    borderRadius: 18,
    backgroundColor: theme.accentDim,
    borderWidth: 1,
    borderColor: theme.accent + '33',
    paddingHorizontal: 12,
    marginTop: 12,
  },
  ibanVisibilityIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.accent + '1f',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  ibanVisibilityCopy: {
    flex: 1,
    minWidth: 0,
  },
  ibanVisibilityTitle: {
    color: theme.text,
    fontSize: 13,
    fontWeight: '900',
  },
  ibanVisibilityText: {
    color: theme.textSub,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    marginTop: 3,
  },
  statsSection: {
    marginHorizontal: 20,
    marginTop: 16,
    borderRadius: 24,
    overflow: 'hidden',
  },
  wrappedCard: {
    minHeight: 360,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 18,
    overflow: 'hidden',
  },
  wrappedTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  wrappedBadge: {
    minHeight: 32,
    borderRadius: 16,
    backgroundColor: theme.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
  wrappedBadgeText: {
    color: '#07110d',
    fontSize: 12,
    fontWeight: '900',
  },
  wrappedYear: {
    color: 'rgba(255,255,255,0.58)',
    fontSize: 12,
    fontWeight: '900',
  },
  wrappedTitle: {
    color: theme.text,
    fontSize: 34,
    fontWeight: '900',
    marginTop: 24,
    letterSpacing: 0,
  },
  wrappedSubtitle: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 20,
    marginTop: 8,
  },
  wrappedHeroMetric: {
    minHeight: 118,
    borderRadius: 24,
    backgroundColor: 'rgba(0, 193, 124, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(0, 193, 124, 0.32)',
    justifyContent: 'center',
    padding: 18,
    marginTop: 18,
  },
  wrappedMetricLabel: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 12,
    fontWeight: '900',
  },
  wrappedMetricValue: {
    color: '#fff',
    fontSize: 38,
    fontWeight: '900',
    marginTop: 6,
    letterSpacing: 0,
  },
  wrappedInsightRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  wrappedInsight: {
    flex: 1,
    minHeight: 106,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 12,
  },
  wrappedInsightIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(0, 193, 124, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 9,
  },
  wrappedInsightLabel: {
    color: 'rgba(255,255,255,0.58)',
    fontSize: 11,
    fontWeight: '900',
  },
  wrappedInsightValue: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '900',
    marginTop: 4,
  },
  wrappedFooter: {
    minHeight: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0,0,0,0.22)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    marginTop: 14,
  },
  wrappedFooterText: {
    flex: 1,
    color: 'rgba(255,255,255,0.72)',
    fontSize: 12,
    fontWeight: '800',
  },
  profileBadgesSection: {
    marginHorizontal: 20,
    marginTop: 18,
  },
  profileBadgeList: {
    gap: 12,
    paddingRight: 20,
  },
  profileBadgeCard: {
    width: 168,
    minHeight: 146,
    borderRadius: 22,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 14,
  },
  profileBadgeIcon: {
    width: 42,
    height: 42,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  profileBadgeTitle: {
    color: theme.text,
    fontSize: 14,
    fontWeight: '900',
  },
  profileBadgeGroup: {
    color: theme.textSub,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 5,
  },
  profileBadgeAmount: {
    color: theme.accent,
    fontSize: 14,
    fontWeight: '900',
    marginTop: 10,
  },
  profileBadgeEmpty: {
    minHeight: 88,
    borderRadius: 20,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  profileBadgeEmptyText: {
    color: theme.textSub,
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
  securitySection: {
    marginHorizontal: 20,
    marginTop: 16,
    backgroundColor: theme.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 16,
  },
  securityStatusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 74,
    borderRadius: 18,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    paddingHorizontal: 12,
    marginTop: 10,
  },
  securityStatusIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: theme.accent + '1f',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  securityStatusCopy: {
    flex: 1,
    minWidth: 0,
    paddingRight: 10,
  },
  securityStatusTitle: {
    color: theme.text,
    fontSize: 14,
    fontWeight: '900',
  },
  securityStatusText: {
    color: theme.textSub,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    marginTop: 3,
  },
  sessionBadge: {
    minHeight: 28,
    borderRadius: 14,
    backgroundColor: theme.accentDim,
    borderWidth: 1,
    borderColor: theme.accent + '33',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  sessionBadgeText: {
    color: theme.accent,
    fontSize: 11,
    fontWeight: '900',
  },
  securityAction: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 74,
    borderRadius: 18,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    paddingHorizontal: 12,
    marginTop: 10,
  },
  securityActionIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: theme.accent + '1f',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  securityActionCopy: {
    flex: 1,
    minWidth: 0,
    paddingRight: 12,
  },
  securityActionTitle: {
    color: theme.text,
    fontSize: 14,
    fontWeight: '900',
  },
  securityActionText: {
    color: theme.textSub,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    marginTop: 3,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.68)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  passwordModal: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 22,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 18,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 14,
    marginBottom: 14,
  },
  modalTitle: {
    color: theme.text,
    fontSize: 20,
    fontWeight: '900',
  },
  modalSub: {
    color: theme.textSub,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
    marginTop: 4,
  },
  modalCloseButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  passwordField: {
    marginTop: 12,
  },
  passwordLabel: {
    color: theme.textSub,
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 7,
  },
  passwordInput: {
    minHeight: 50,
    borderRadius: 16,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    color: theme.text,
    fontSize: 15,
    fontWeight: '700',
    paddingHorizontal: 14,
  },
  passwordSaveButton: {
    minHeight: 52,
    borderRadius: 18,
    backgroundColor: theme.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
  },
  passwordSaveButtonDisabled: {
    opacity: 0.65,
  },
  passwordSaveText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '900',
  },
  logoutButton: {
    marginHorizontal: 20,
    marginTop: 18,
    minHeight: 54,
    borderRadius: 18,
    backgroundColor: '#9f1d2e',
    borderWidth: 1,
    borderColor: '#c73548',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  logoutText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
  },
});
