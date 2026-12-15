import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Share, Switch, View, Text, ScrollView, TouchableOpacity, StyleSheet, TextInput } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather, MaterialCommunityIcons } from '../components/PhosphorIcon';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import { PASSWORD_RULE_TEXT, validatePassword } from '../utils/validation';
import { theme } from '../theme.js';
import { apiFetch } from '../api/client';
import Avatar from '../components/Avatar';
import { AVATAR_OPTIONS } from '../constants/avatars';
import { formatMoney } from '../utils/money';
import { copyToClipboard } from '../utils/clipboard';
import { formatIbanInput, normalizeIban } from '../utils/iban';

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
  const { user, logout, updateUser } = useAuth();
  const savedIban = user?.iban || '';
  const [ibanInput, setIbanInput] = useState(savedIban);
  const [ibanSaving, setIbanSaving] = useState(false);
  const [ibanCopied, setIbanCopied] = useState(false);
  const [avatarPickerVisible, setAvatarPickerVisible] = useState(false);
  const [avatarSavingKey, setAvatarSavingKey] = useState(null);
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

  const displayName = user?.name || 'Kullanıcı';
  const username = user?.username ? `@${user.username}` : '@profil';
  const email = user?.email || 'Email bilgisi yok';
  const ibanDirty = normalizeIban(ibanInput) !== normalizeIban(savedIban);
  // Bu ayın toplamları para birimi bazında: [{ currency, total, count }] — birimler toplanmaz.
  const monthlyTotals = Array.isArray(profileStats?.monthlyTotals) ? profileStats.monthlyTotals : [];
  const monthlyCount = monthlyTotals.reduce((count, item) => count + Number(item.count || 0), 0);
  const monthlyTotalsLabel = monthlyTotals.length > 0
    ? monthlyTotals.map(item => formatMoney(item.total, item.currency)).join(' · ')
    : formatMoney(0);
  const topCategoryName = profileStats?.topCategory?.name || 'Henüz yok';
  const activeGroupName = profileStats?.activeGroup?.name || 'Henüz yok';
  const totalExpenses = profileStats?.totalExpenses || 0;
  // Ruh hali harcama adedine göre (farklı birimlerdeki tutarlar karşılaştırılamaz).
  const wrappedMood = monthlyCount > 0
    ? monthlyCount >= 15
      ? 'Büyük oynayan'
      : monthlyCount >= 5
        ? 'Sosyal harcamacı'
        : 'Dengeli takipçi'
    : 'Yeni sezon başlıyor';
  const userStorageKey = useMemo(() => user?.id || user?.email || user?.username || 'local', [user]);
  const legacyIbanStorageKey = useMemo(() => `profile_ibans_${userStorageKey}`, [userStorageKey]);
  const notificationStorageKey = useMemo(() => (
    `profile_notification_preferences_${userStorageKey}`
  ), [userStorageKey]);

  useEffect(() => {
    setIbanInput(savedIban);
  }, [savedIban]);

  // Eski sürüm IBAN'ları cihazda saklıyordu; ilkini bir kez sunucuya taşı.
  useEffect(() => {
    if (!user?.id || savedIban) return;

    const migrateLegacyIban = async () => {
      try {
        const stored = await AsyncStorage.getItem(legacyIbanStorageKey);
        if (!stored) return;

        const legacyIban = (JSON.parse(stored) || []).find(value => normalizeIban(value));
        await AsyncStorage.removeItem(legacyIbanStorageKey);
        if (!legacyIban) return;

        try {
          const data = await apiFetch('/api/auth/me/iban', { method: 'PUT', body: { iban: legacyIban } });
          await updateUser(data.user);
        } catch {
          // Geçersizse kullanıcı görüp düzeltebilsin diye alana koy.
          setIbanInput(formatIbanInput(legacyIban));
        }
      } catch (error) {
        console.log('Legacy IBAN migration error:', error);
      }
    };

    migrateLegacyIban();
  }, [user?.id, savedIban, legacyIbanStorageKey]);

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
        const data = await apiFetch(`/api/expenses/user/${user.id}/stats`);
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
        const data = await apiFetch(`/api/Split/users/${userId}/badges`);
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

  const handleLogout = async () => {
    await logout();
  };

  const handleSaveIban = async () => {
    setIbanSaving(true);
    try {
      const data = await apiFetch('/api/auth/me/iban', {
        method: 'PUT',
        body: { iban: normalizeIban(ibanInput) || null },
        errorMessage: 'IBAN kaydedilemedi',
      });
      await updateUser(data.user);
      Alert.alert('Kaydedildi', normalizeIban(ibanInput) ? 'IBAN bilgin güncellendi.' : 'IBAN bilgin kaldırıldı.');
    } catch (error) {
      Alert.alert('IBAN kaydedilemedi', error.message);
    } finally {
      setIbanSaving(false);
    }
  };

  const handleCopyIban = async () => {
    if (!savedIban) return;
    const copied = await copyToClipboard(normalizeIban(savedIban));
    if (copied) {
      setIbanCopied(true);
      setTimeout(() => setIbanCopied(false), 2000);
    } else {
      Alert.alert('Kopyalanamadı', 'IBAN kopyalanırken bir sorun oluştu.');
    }
  };

  const handleSelectAvatar = async (avatarKey) => {
    if (!user?.id || avatarKey === user?.avatarKey) {
      setAvatarPickerVisible(false);
      return;
    }

    setAvatarSavingKey(avatarKey);
    try {
      const data = await apiFetch(`/api/auth/user/${user.id}/avatar`, {
        method: 'PUT',
        body: { avatarKey },
        errorMessage: 'Avatar güncellenemedi',
      });
      await updateUser(data.user);
      setAvatarPickerVisible(false);
    } catch (error) {
      Alert.alert('Hata', error.message);
    } finally {
      setAvatarSavingKey(null);
    }
  };

  const handleShareProfile = async () => {
    const shareLines = [
      displayName,
      username,
      savedIban ? `IBAN: ${savedIban}` : null,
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

    const passwordError = validatePassword(normalizedNewPassword);
    if (passwordError) {
      Alert.alert('Geçersiz şifre', passwordError);
      return;
    }

    if (normalizedNewPassword !== normalizedConfirmPassword) {
      Alert.alert('Şifreler eşleşmiyor', 'Yeni şifre ve tekrar alanı aynı olmalı.');
      return;
    }

    setPasswordSaving(true);

    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: {
          currentPassword: normalizedCurrentPassword,
          newPassword: normalizedNewPassword,
        },
        errorMessage: 'Şifre değiştirilemedi',
      });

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
        colors={theme.gradients.heroDeep}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.hero, { paddingTop: insets.top + 8 }]}
      >
        <View style={styles.heroTop}>
          <TouchableOpacity style={styles.iconButton} onPress={() => navigation.goBack()}>
            <Feather name="chevron-left" size={22} color={theme.white} />
          </TouchableOpacity>
          <Text style={styles.heroTitle}>Profilim</Text>
          <View style={styles.iconButtonPlaceholder} />
        </View>

        <TouchableOpacity
          style={styles.avatarWrap}
          activeOpacity={0.8}
          onPress={() => setAvatarPickerVisible(true)}
        >
          <Avatar avatarKey={user?.avatarKey} size={96} style={styles.heroAvatar} />
          <View style={styles.avatarEditBadge}>
            <Feather name="edit-3" size={13} color={theme.onAccent} />
          </View>
        </TouchableOpacity>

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
            <Feather name="share-2" size={16} color={theme.white} />
            <Text style={styles.shareButtonText}>Paylaş</Text>
          </TouchableOpacity>
        </View>

        <LinearGradient
          colors={theme.gradients.card}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.profileShareCard}
        >
          <Avatar avatarKey={user?.avatarKey} size={58} style={styles.shareAvatarIcon} />
          <View style={styles.shareCopy}>
            <Text style={styles.shareName}>{displayName}</Text>
            <Text style={styles.shareUsername}>{username}</Text>
            <View style={styles.shareIbanRow}>
              <Feather name="credit-card" size={14} color={theme.accent} />
              <Text style={styles.shareIbanText} numberOfLines={1}>
                {savedIban || 'IBAN eklendiğinde burada görünür'}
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
          <View style={styles.sectionHeaderCopy}>
            <Text style={styles.sectionTitle}>IBAN</Text>
            <Text style={styles.sectionSub}>Sana borcu olanlar ödeme yaparken bu hesabı görür</Text>
          </View>
          {savedIban ? (
            <View style={styles.saveBadge}>
              <Feather name="check-circle" size={14} color={theme.accent} />
              <Text style={styles.saveBadgeText}>Kayıtlı</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.ibanCard}>
          <View style={styles.ibanIcon}>
            <Feather name="credit-card" size={20} color={theme.accent} />
          </View>
          <View style={styles.ibanBody}>
            <Text style={styles.ibanLabel}>Hesap numarası</Text>
            <TextInput
              value={ibanInput}
              onChangeText={(value) => setIbanInput(formatIbanInput(value))}
              placeholder="TR00 0000 0000 0000 0000 0000 00"
              placeholderTextColor={theme.textDim}
              autoCapitalize="characters"
              autoCorrect={false}
              style={styles.ibanInput}
            />
          </View>
          {ibanDirty ? (
            <TouchableOpacity
              style={styles.copyButton}
              activeOpacity={0.75}
              onPress={handleSaveIban}
              disabled={ibanSaving}
            >
              {ibanSaving ? (
                <ActivityIndicator size="small" color={theme.onAccent} />
              ) : (
                <>
                  <Feather name="check" size={18} color={theme.onAccent} />
                  <Text style={styles.copyButtonText}>Kaydet</Text>
                </>
              )}
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[
                styles.copyButton,
                !savedIban && styles.copyButtonDisabled,
                ibanCopied && styles.copyButtonActive,
              ]}
              activeOpacity={savedIban ? 0.75 : 1}
              onPress={handleCopyIban}
              disabled={!savedIban}
            >
              <Feather
                name={ibanCopied ? 'check' : 'copy'}
                size={18}
                color={savedIban ? theme.onAccent : theme.textDim}
              />
              <Text style={[styles.copyButtonText, !savedIban && styles.copyButtonTextDisabled]}>
                {ibanCopied ? 'Kopyalandı' : 'Kopyala'}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.ibanVisibilityNotice}>
          <View style={styles.ibanVisibilityIcon}>
            <Feather name="shield" size={18} color={theme.accent} />
          </View>
          <View style={styles.ibanVisibilityCopy}>
            <Text style={styles.ibanVisibilityTitle}>Güvenli görünürlük</Text>
            <Text style={styles.ibanVisibilityText}>
              IBAN'ın yalnızca aynı grupta olduğun ve sana ödeme yapması gereken kişilere gösterilir.
              Silmek için alanı boşaltıp kaydet.
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.statsSection}>
        <LinearGradient
          colors={[theme.accentDeep, theme.accentBg, theme.surface]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.wrappedCard}
        >
          <View style={styles.wrappedTopRow}>
            <View style={styles.wrappedBadge}>
              <Feather name="zap" size={14} color={theme.onAccent} />
              <Text style={styles.wrappedBadgeText}>Aylık özetin</Text>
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
                ? `Bu ay finansal karakterin ${monthlyTotalsLabel} ile kendini gösterdi.`
                : 'İlk harcamanı eklediğinde burada küçük bir hikaye oluşacak.'}
          </Text>

          <View style={styles.wrappedHeroMetric}>
            <Text style={styles.wrappedMetricLabel}>Bu ay sahnede</Text>
            <Text style={styles.wrappedMetricValue} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.5}>
              {statsLoading ? '...' : monthlyTotalsLabel}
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
            <Feather name="bar-chart-2" size={15} color={theme.textOnDark} />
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
                <Text style={styles.profileBadgeAmount}>{formatMoney(badge.amount, badge.currency)}</Text>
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
        <Feather name="log-out" size={20} color={theme.white} />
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
                placeholder={PASSWORD_RULE_TEXT}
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

      <Modal
        visible={avatarPickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setAvatarPickerVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.passwordModal}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Avatar seç</Text>
                <Text style={styles.modalSub}>Gruplarda ve ödemelerde bu görünür.</Text>
              </View>
              <TouchableOpacity style={styles.modalCloseButton} onPress={() => setAvatarPickerVisible(false)}>
                <Feather name="x" size={18} color={theme.text} />
              </TouchableOpacity>
            </View>
            <View style={styles.avatarGrid}>
              {AVATAR_OPTIONS.map(option => {
                const selected = option.key === user?.avatarKey;
                return (
                  <TouchableOpacity
                    key={option.key}
                    style={[styles.avatarOption, selected && { borderColor: option.color }]}
                    activeOpacity={0.8}
                    disabled={avatarSavingKey !== null}
                    onPress={() => handleSelectAvatar(option.key)}
                  >
                    {avatarSavingKey === option.key ? (
                      <ActivityIndicator size="small" color={option.color} />
                    ) : (
                      <Avatar avatarKey={option.key} size={52} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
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
    shadowColor: theme.palette.green600,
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
    backgroundColor: theme.glassLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonPlaceholder: {
    width: 38,
    height: 38,
  },
  heroTitle: {
    color: theme.white,
    fontSize: theme.type.xl,
    fontWeight: theme.weight.bold,
  },
  heroAvatar: {
    borderWidth: 2,
  },
  avatarEditBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: theme.accent,
    borderWidth: 2,
    borderColor: theme.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareAvatarIcon: {
    marginRight: 14,
  },
  sectionHeaderCopy: {
    flex: 1,
  },
  avatarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    marginTop: 8,
  },
  avatarOption: {
    width: 64,
    height: 64,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarWrap: {
    alignSelf: 'center',
    position: 'relative',
    marginBottom: 14,
  },
  name: {
    color: theme.white,
    fontSize: theme.type.h2,
    fontWeight: theme.weight.bold,
    textAlign: 'center',
  },
  username: {
    color: theme.textOnDark,
    fontSize: theme.type.lg,
    fontWeight: theme.weight.medium,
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
    color: theme.white,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.bold,
  },
  profileShareCard: {
    minHeight: 116,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: theme.glassBorder,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    overflow: 'hidden',
  },
  shareCopy: {
    flex: 1,
    minWidth: 0,
  },
  shareName: {
    color: theme.white,
    fontSize: theme.type.xl,
    fontWeight: theme.weight.bold,
  },
  shareUsername: {
    color: theme.textOnDarkDim,
    fontSize: theme.type.md,
    fontWeight: theme.weight.bold,
    marginTop: 3,
  },
  shareIbanRow: {
    minHeight: 32,
    borderRadius: 16,
    backgroundColor: theme.glassBorder,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    marginTop: 10,
  },
  shareIbanText: {
    flex: 1,
    color: theme.textOnDark,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.bold,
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
    fontSize: theme.type.sm,
    fontWeight: theme.weight.medium,
    marginBottom: 3,
  },
  infoValue: {
    color: theme.text,
    fontSize: theme.type.lg,
    fontWeight: theme.weight.medium,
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
    fontSize: theme.type.lg,
    fontWeight: theme.weight.bold,
  },
  sectionSub: {
    color: theme.textSub,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.medium,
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
    fontSize: theme.type.xs,
    fontWeight: theme.weight.bold,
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
    fontSize: theme.type.xs,
    fontWeight: theme.weight.bold,
    marginBottom: 4,
  },
  ibanInput: {
    minHeight: 32,
    color: theme.text,
    fontSize: theme.type.lg,
    fontWeight: theme.weight.bold,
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
    color: theme.white,
    fontSize: theme.type.xs,
    fontWeight: theme.weight.bold,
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
    fontSize: theme.type.base,
    fontWeight: theme.weight.bold,
  },
  preferenceDescription: {
    color: theme.textSub,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.medium,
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
    fontSize: theme.type.md,
    fontWeight: theme.weight.bold,
  },
  ibanVisibilityText: {
    color: theme.textSub,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.medium,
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
    borderColor: theme.glassBorder,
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
    color: theme.onAccent,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.bold,
  },
  wrappedYear: {
    color: theme.textOnDarkDim,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.bold,
  },
  wrappedTitle: {
    color: theme.text,
    fontSize: theme.type.display,
    fontWeight: theme.weight.bold,
    marginTop: 24,
    letterSpacing: 0,
  },
  wrappedSubtitle: {
    color: theme.textOnDarkDim,
    fontSize: theme.type.base,
    fontWeight: theme.weight.medium,
    lineHeight: 20,
    marginTop: 8,
  },
  wrappedHeroMetric: {
    minHeight: 118,
    borderRadius: 24,
    backgroundColor: theme.accentGlow,
    borderWidth: 1,
    borderColor: theme.accentGlow,
    justifyContent: 'center',
    padding: 18,
    marginTop: 18,
  },
  wrappedMetricLabel: {
    color: theme.textOnDarkDim,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.bold,
  },
  wrappedMetricValue: {
    color: theme.white,
    fontSize: theme.type.display,
    fontWeight: theme.weight.bold,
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
    backgroundColor: theme.glassBorder,
    borderWidth: 1,
    borderColor: theme.glassBorder,
    padding: 12,
  },
  wrappedInsightIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: theme.accentGlow,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 9,
  },
  wrappedInsightLabel: {
    color: theme.textOnDarkDim,
    fontSize: theme.type.xs,
    fontWeight: theme.weight.bold,
  },
  wrappedInsightValue: {
    color: theme.white,
    fontSize: theme.type.lg,
    fontWeight: theme.weight.bold,
    marginTop: 4,
  },
  wrappedFooter: {
    minHeight: 38,
    borderRadius: 19,
    backgroundColor: theme.glass,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    marginTop: 14,
  },
  wrappedFooterText: {
    flex: 1,
    color: theme.textOnDarkDim,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.bold,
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
    fontSize: theme.type.base,
    fontWeight: theme.weight.bold,
  },
  profileBadgeGroup: {
    color: theme.textSub,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.medium,
    marginTop: 5,
  },
  profileBadgeAmount: {
    color: theme.accent,
    fontSize: theme.type.base,
    fontWeight: theme.weight.bold,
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
    fontSize: theme.type.md,
    fontWeight: theme.weight.bold,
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
    fontSize: theme.type.base,
    fontWeight: theme.weight.bold,
  },
  securityStatusText: {
    color: theme.textSub,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.medium,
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
    fontSize: theme.type.xs,
    fontWeight: theme.weight.bold,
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
    fontSize: theme.type.base,
    fontWeight: theme.weight.bold,
  },
  securityActionText: {
    color: theme.textSub,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.medium,
    lineHeight: 16,
    marginTop: 3,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: theme.overlay,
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
    fontSize: theme.type.xxl,
    fontWeight: theme.weight.bold,
  },
  modalSub: {
    color: theme.textSub,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.medium,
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
    fontSize: theme.type.sm,
    fontWeight: theme.weight.bold,
    marginBottom: 7,
  },
  passwordInput: {
    minHeight: 50,
    borderRadius: 16,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    color: theme.text,
    fontSize: theme.type.lg,
    fontWeight: theme.weight.medium,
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
    color: theme.white,
    fontSize: theme.type.lg,
    fontWeight: theme.weight.bold,
  },
  logoutButton: {
    marginHorizontal: 20,
    marginTop: 18,
    minHeight: 54,
    borderRadius: 18,
    backgroundColor: theme.dangerDeep,
    borderWidth: 1,
    borderColor: theme.dangerDeep,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  logoutText: {
    color: theme.white,
    fontSize: theme.type.lg,
    fontWeight: theme.weight.bold,
  },
});
