import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet, Image,
  Alert, ActivityIndicator, RefreshControl, Modal, ScrollView
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Feather, MaterialCommunityIcons } from '../components/PhosphorIcon';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { apiFetch } from '../api/client';
import { useAuth } from '../contexts/AuthContext';
import { theme } from '../theme.js';
import { DEFAULT_CURRENCY } from '../constants/currencies';
import { formatMoney } from '../utils/money';
import { getGroupIconOption, getGroupPhotoUri } from '../constants/groupIcons';
import Avatar from '../components/Avatar';

const EXPENSE_CATEGORY_ICONS = [
  { match: ['araba', 'taksi', 'otobüs', 'metro', 'tren', 'uçak', 'yakıt', 'otopark', 'ulaşım'], icon: 'navigation', color: '#22d3ee' },
  { match: ['kira', 'fatura', 'tamir', 'mobilya', 'temizlik', 'aidat', 'bahçe', 'home'], icon: 'home', color: '#f59e0b' },
  { match: ['yemek', 'market', 'içecek', 'kahve', 'tatlı', 'atıştırmalık', 'yiyecek'], icon: 'silverware-fork-knife', iconSet: 'MaterialCommunityIcons', color: '#10b981' },
  { match: ['otel', 'airbnb', 'hostel', 'kamp', 'resort', 'konaklama'], icon: 'map-pin', color: '#818cf8' },
  { match: ['sinema', 'konser', 'bar', 'oyun', 'spor etkinliği', 'müze', 'eğlence'], icon: 'music', color: '#ec4899' },
  { match: ['giyim', 'elektronik', 'hediye', 'kozmetik', 'ev eşyası', 'aksesuar', 'alışveriş'], icon: 'shopping-bag', color: '#f97316' },
  { match: ['doktor', 'ilaç', 'diş', 'terapi', 'spor salonu', 'sigorta', 'sağlık'], icon: 'activity', color: '#ef4444' },
  { match: ['kurs', 'kitap', 'okul', 'online eğitim', 'sertifika', 'eğitim'], icon: 'edit-3', color: '#a855f7' },
  { match: ['ofis', 'toplantı', 'yazılım', 'ekipman', 'kargo', 'iş'], icon: 'briefcase', color: '#3b82f6' },
  { match: ['bakım', 'kuaför', 'hobi', 'abonelik', 'bağış', 'kişisel'], icon: 'user', color: '#eab308' },
  { match: ['banka ücreti', 'vergi', 'komisyon', 'borç', 'yatırım', 'finans'], icon: 'credit-card', color: '#14b8a6' },
];

const getExpenseCategoryIcon = (category = '') => {
  const normalized = category.toLocaleLowerCase('tr-TR');
  return EXPENSE_CATEGORY_ICONS.find(item =>
    item.match.some(keyword => normalized.includes(keyword))
  ) || { icon: 'file-text', color: theme.accent };
};

const ExpenseCategoryIcon = ({ categoryIcon }) => {
  if (categoryIcon.iconSet === 'MaterialCommunityIcons') {
    return <MaterialCommunityIcons name={categoryIcon.icon} size={18} color={categoryIcon.color} />;
  }

  return <Feather name={categoryIcon.icon} size={18} color={categoryIcon.color} />;
};

const BadgeIcon = ({ badge, size = 18 }) => {
  const iconName = badge.icon || 'award';
  const iconColor = badge.color || theme.accent;

  if (badge.iconSet === 'MaterialCommunityIcons') {
    return <MaterialCommunityIcons name={iconName} size={size} color={iconColor} />;
  }

  return <Feather name={iconName} size={size} color={iconColor} />;
};

export default function GroupDetailScreen({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { groupId, groupName } = route.params;
  const [expenses, setExpenses] = useState([]);
  const [users, setUsers] = useState([]);
  const [friends, setFriends] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [deletingExpenseId, setDeletingExpenseId] = useState(null);
  const [memberModalVisible, setMemberModalVisible] = useState(false);
  const [addingMemberId, setAddingMemberId] = useState(null);
  const [weeklyBadges, setWeeklyBadges] = useState([]);
  const [expenseToDelete, setExpenseToDelete] = useState(null);
  const [ledger, setLedger] = useState(null);
  const [group, setGroup] = useState(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const isExpired = Boolean(group?.isExpired ?? ledger?.isExpired);
  const userId = user?.id ?? user?.Id ?? user?.userId;
  const currencyCode = ledger?.currency || expenses[0]?.currency || DEFAULT_CURRENCY;
  const myBalance = Number(ledger?.members?.find(member => member.userId === userId)?.balance || 0);

  // Ekran her odaklandığında (ör. harcama ekleyip/düzenleyip dönünce) yenile.
  useFocusEffect(useCallback(() => {
    loadData();
  }, [groupId, userId]));

  const totalAmount = useMemo(() => {
    return expenses.reduce((sum, expense) => sum + Number(expense.amount || 0), 0);
  }, [expenses]);

  const loadData = async () => {
    try {
      await Promise.all([fetchGroup(), fetchExpenses(), fetchUsers(), fetchFriends(), fetchWeeklyBadges(), fetchLedger()]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchExpenses = async () => {
    try {
      const data = await apiFetch(`/api/Split/groups/${groupId}/expenses`);
      setExpenses(Array.isArray(data) ? data : []);
    } catch (e) {
      Alert.alert('Hata', e.message || 'Harcamalar yüklenemedi');
    }
  };

  const fetchGroup = async () => {
    try {
      setGroup(await apiFetch(`/api/Split/groups/${groupId}`));
    } catch (e) {
      console.log('Group load error:', e);
    }
  };

  const pickGroupPhoto = async () => {
    if (uploadingPhoto) return;

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('İzin gerekli', 'Grup fotoğrafı seçebilmek için galeri erişimine izin vermelisin.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
      base64: true,
    });
    if (result.canceled || !result.assets?.length) return;

    const asset = result.assets[0];
    if (!asset.base64) {
      Alert.alert('Hata', 'Fotoğraf okunamadı.');
      return;
    }

    setUploadingPhoto(true);
    try {
      await apiFetch(`/api/Split/groups/${groupId}/photo`, {
        method: 'POST',
        body: { base64Image: asset.base64, mimeType: asset.mimeType || 'image/jpeg' },
        errorMessage: 'Fotoğraf yüklenemedi',
      });
      await fetchGroup();
    } catch (e) {
      Alert.alert('Fotoğraf yüklenemedi', e.message);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const fetchLedger = async () => {
    try {
      setLedger(await apiFetch(`/api/Split/groups/${groupId}/balances`));
    } catch (e) {
      console.log('Ledger load error:', e);
    }
  };

  const fetchUsers = async () => {
    try {
      const data = await apiFetch(`/api/Split/groups/${groupId}/members`);
      setUsers(Array.isArray(data) ? data : []);
    } catch (e) {
      Alert.alert('Hata', e.message || 'Üyeler yüklenemedi');
    }
  };

  const fetchFriends = async () => {
    if (!userId) {
      setFriends([]);
      return;
    }

    try {
      const data = await apiFetch(`/api/friends/list/${userId}`);
      setFriends(Array.isArray(data) ? data : []);
    } catch (e) {
      console.log('Friends load error:', e);
    }
  };

  const fetchWeeklyBadges = async () => {
    try {
      const data = await apiFetch(`/api/Split/groups/${groupId}/weekly-badges`);
      setWeeklyBadges(Array.isArray(data?.badges) ? data.badges : []);
    } catch (e) {
      console.log('Weekly badges load error:', e);
      setWeeklyBadges([]);
    }
  };

  const isCurrentUserAdmin = users.some(member => member.id === userId && member.isAdmin);
  const addableFriends = friends.filter(friend => !users.some(member => member.id === friend.id));

  const openMemberModal = () => {
    fetchUsers();
    fetchFriends();
    setMemberModalVisible(true);
  };

  const addFriendToGroup = async (friend) => {
    if (!userId) {
      Alert.alert('Hata', 'Kullanıcı girişi gerekli');
      return;
    }

    setAddingMemberId(friend.id);
    try {
      await apiFetch(`/api/Split/groups/${groupId}/members`, {
        method: 'POST',
        body: { userId: friend.id },
        errorMessage: 'Arkadaş gruba eklenemedi',
      });

      await fetchUsers();
      Alert.alert('Başarılı', `${friend.name || friend.username} gruba eklendi.`);
    } catch (e) {
      Alert.alert('Hata', e.message || 'Arkadaş gruba eklenemedi');
    } finally {
      setAddingMemberId(null);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const deleteExpense = async (expenseId) => {
    if (!expenseId) {
      Alert.alert('Hata', 'Harcama ID bulunamadı');
      return;
    }

    setExpenseToDelete(expenseId);
  };

  const confirmDeleteExpense = async () => {
    if (!expenseToDelete) return;

    setDeletingExpenseId(expenseToDelete);
    try {
      await apiFetch(`/api/Split/groups/${groupId}/expenses/${expenseToDelete}`, {
        method: 'DELETE',
        errorMessage: 'Harcama silinemedi',
      });

      setExpenses(current =>
        current.filter(expense => (expense.id ?? expense.Id) !== expenseToDelete)
      );
      setExpenseToDelete(null);
      await Promise.all([fetchExpenses(), fetchWeeklyBadges(), fetchLedger()]);
    } catch (e) {
      console.log('Delete expense error:', e);
      Alert.alert('Hata', e.message || 'Harcama silinemedi');
    } finally {
      setDeletingExpenseId(null);
    }
  };

  const canModifyExpense = (expense) =>
    !isExpired && (isCurrentUserAdmin || expense.createdByUserId === userId || expense.paidByUserId === userId);

  const groupIcon = getGroupIconOption(group || { name: groupName });
  const groupPhotoUri = getGroupPhotoUri(group);

  const openExpenseEditor = (expenseId) => {
    navigation.navigate('AddExpense', { groupId, expenseId });
  };

  const renderExpense = ({ item }) => {
    const categoryIcon = getExpenseCategoryIcon(item.category);
    const expenseId = item.id ?? item.Id;
    const canModify = canModifyExpense(item);
    const payerLabel = item.paidByUserId === userId ? 'Sen ödedin' : `${item.paidByName || 'Bilinmiyor'} ödedi`;
    const myShare = Number(item.myShare || 0);
    const participantCount = item.shares?.length ?? 0;

    return (
      <TouchableOpacity
        style={styles.expenseCard}
        activeOpacity={canModify ? 0.8 : 1}
        disabled={!canModify}
        onPress={() => openExpenseEditor(expenseId)}
      >
        <View style={[
          styles.expenseIcon,
          {
            backgroundColor: categoryIcon.color + '18',
            borderColor: categoryIcon.color + '44',
          }
        ]}>
          <ExpenseCategoryIcon categoryIcon={categoryIcon} />
        </View>

        <View style={styles.expenseInfo}>
          <Text style={styles.expenseTitle} numberOfLines={1}>{item.category}</Text>
          <Text style={styles.expenseMeta} numberOfLines={1}>
            {payerLabel}{item.description ? ` • ${item.description}` : ''}
          </Text>
          <Text style={styles.expenseShareText} numberOfLines={1}>
            {myShare > 0
              ? `Senin payın ${formatMoney(myShare, item.currency)} · ${participantCount} kişi`
              : `Payın yok · ${participantCount} kişi`}
          </Text>
        </View>

        <View style={styles.expenseRight}>
          <Text style={styles.expenseAmount}>{formatMoney(item.amount, item.currency)}</Text>
          {canModify && (
            <View style={styles.expenseActions}>
              <TouchableOpacity
                style={styles.editButton}
                onPress={() => openExpenseEditor(expenseId)}
                activeOpacity={0.72}
              >
                <Feather name="edit-3" size={14} color={theme.accent} />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.deleteButton}
                onPress={() => deleteExpense(expenseId)}
                disabled={deletingExpenseId === expenseId}
                activeOpacity={0.72}
              >
                {deletingExpenseId === expenseId ? (
                  <ActivityIndicator size="small" color={theme.red} />
                ) : (
                  <Feather name="trash-2" size={15} color={theme.red} />
                )}
              </TouchableOpacity>
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity style={styles.headerButton} onPress={() => navigation.goBack()}>
          <Feather name="chevron-left" size={24} color={theme.text} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.groupPhoto, { backgroundColor: groupIcon.color + '22', borderColor: groupIcon.color + '55' }]}
          activeOpacity={0.8}
          onPress={pickGroupPhoto}
        >
          {groupPhotoUri ? (
            <Image source={{ uri: groupPhotoUri }} style={styles.groupPhotoImage} />
          ) : (
            <Feather name={groupIcon.icon} size={22} color={groupIcon.color} />
          )}
          <View style={styles.groupPhotoBadge}>
            {uploadingPhoto ? (
              <ActivityIndicator size="small" color={theme.onAccent} />
            ) : (
              <Feather name="camera" size={11} color={theme.onAccent} />
            )}
          </View>
        </TouchableOpacity>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>{isExpired ? 'SÜRESİ DOLDU' : 'GRUP'}</Text>
          <Text style={styles.headerTitle} numberOfLines={1}>{group?.name || groupName}</Text>
        </View>
      </View>

      <FlatList
        data={expenses}
        keyExtractor={(item) => String(item.id ?? item.Id)}
        renderItem={renderExpense}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <>
            <LinearGradient
              colors={['#063826', '#0b4c36', '#00a86b']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.summaryCard}
            >
              <Text style={styles.summaryLabel}>Toplam Harcama</Text>
              <Text style={styles.summaryAmount}>{formatMoney(totalAmount, currencyCode)}</Text>
              <View style={styles.summaryFooter}>
                <View style={styles.summaryPill}>
                  <Feather name="file-text" size={13} color={theme.text} />
                  <Text style={styles.summaryPillText}>{expenses.length} harcama</Text>
                </View>
                {ledger && (
                  <View style={styles.summaryPill}>
                    <Feather name={myBalance >= 0 ? 'trending-up' : 'trending-down'} size={13} color={theme.text} />
                    <Text style={styles.summaryPillText}>
                      {Math.abs(myBalance) < 0.005
                        ? 'Hesabın kapalı'
                        : myBalance > 0
                          ? `Alacağın ${formatMoney(myBalance, currencyCode)}`
                          : `Borcun ${formatMoney(-myBalance, currencyCode)}`}
                    </Text>
                  </View>
                )}
              </View>
            </LinearGradient>

            {isExpired && (
              <View style={styles.expiredBanner}>
                <Feather name="clock" size={16} color={theme.amber} />
                <Text style={styles.expiredText}>
                  Bu grubun süresi doldu. Yeni harcama eklenemez; kalan borçlar Ödemeler'den kapatılabilir.
                </Text>
              </View>
            )}

            <View style={styles.actionRow}>
              <TouchableOpacity
                style={[styles.primaryAction, isExpired && styles.actionDisabled]}
                activeOpacity={0.82}
                disabled={isExpired}
                onPress={() => navigation.navigate('AddExpense', { groupId })}
              >
                <Feather name="plus" size={18} color={theme.onAccent} />
                <Text style={styles.primaryActionText}>Harcama Ekle</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.secondaryAction}
                activeOpacity={0.82}
                onPress={() => navigation.navigate('Transfers', { groupId })}
              >
                <Feather name="repeat" size={18} color={theme.accent} />
                <Text style={styles.secondaryActionText}>Ödemeler</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.memberPanel}>
              <View style={styles.memberPanelHeader}>
                <View>
                  <Text style={styles.memberPanelTitle}>Üyeler</Text>
                  <Text style={styles.memberPanelSub}>{users.length} kişi bu grupta</Text>
                </View>
                {isCurrentUserAdmin && (
                  <TouchableOpacity style={styles.memberAddButton} activeOpacity={0.78} onPress={openMemberModal}>
                    <Feather name="user-plus" size={16} color="#07110d" />
                    <Text style={styles.memberAddButtonText}>Arkadaş ekle</Text>
                  </TouchableOpacity>
                )}
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.memberChips}>
                {users.map(member => (
                  <View key={member.id} style={[styles.memberChip, member.isAdmin && styles.memberChipAdmin]}>
                    <Avatar avatarKey={member.avatarKey} size={24} />
                    <Text style={styles.memberChipText}>{member.id === userId ? 'Sen' : (member.name || member.username)}</Text>
                    {member.isAdmin && <Text style={styles.memberAdminText}>Yönetici</Text>}
                  </View>
                ))}
              </ScrollView>
            </View>

            <View style={styles.badgePanel}>
              <View style={styles.badgePanelHeader}>
                <View>
                  <Text style={styles.badgePanelTitle}>Haftanın Rozetleri</Text>
                  <Text style={styles.badgePanelSub}>Bu haftaki grup davranışlarına göre</Text>
                </View>
                <Feather name="award" size={20} color={theme.accent} />
              </View>
              {weeklyBadges.length === 0 ? (
                <View style={styles.badgeEmpty}>
                  <Text style={styles.badgeEmptyText}>Bu hafta rozet vermek için henüz harcama yok</Text>
                </View>
              ) : (
                <View style={styles.badgeGrid}>
                  {weeklyBadges.map((badge) => {
                    const recipients = badge.recipients || [];
                    const recipientNames = recipients
                      .map(recipient => recipient.name || recipient.username)
                      .filter(Boolean)
                      .join(', ');

                    return (
                      <View key={badge.key} style={styles.weeklyBadgeCard}>
                        <View style={[
                          styles.weeklyBadgeIcon,
                          {
                            backgroundColor: `${badge.color || theme.accent}22`,
                            borderColor: `${badge.color || theme.accent}55`,
                          }
                        ]}>
                          <BadgeIcon badge={badge} />
                        </View>
                        <Text style={styles.weeklyBadgeTitle}>{badge.title}</Text>
                        <Text style={styles.weeklyBadgeRecipient} numberOfLines={1}>
                          {recipientNames || 'Henüz yok'}
                        </Text>
                        <Text style={styles.weeklyBadgeAmount}>
                          {formatMoney(badge.amount, badge.currency || currencyCode)}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Harcamalar</Text>
              <Text style={styles.sectionCount}>{expenses.length}</Text>
            </View>
          </>
        }
        ListEmptyComponent={
          loading ? (
            <View style={styles.loadingState}>
              <ActivityIndicator size="large" color={theme.accent} />
              <Text style={styles.loadingText}>Harcamalar yükleniyor...</Text>
            </View>
          ) : (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIcon}>
                <Feather name="file-plus" size={28} color={theme.accent} />
              </View>
              <Text style={styles.emptyTitle}>Henüz harcama yok</Text>
              <Text style={styles.emptySub}>Bu gruba ilk harcamayı ekleyerek hesabı başlat.</Text>
            </View>
          )
        }
      />

      <Modal
        visible={memberModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setMemberModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.memberModal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Gruba arkadaş ekle</Text>
              <TouchableOpacity onPress={() => setMemberModalVisible(false)}>
                <Feather name="x" size={20} color={theme.text} />
              </TouchableOpacity>
            </View>
            {addableFriends.length === 0 ? (
              <View style={styles.modalState}>
                <Feather name="users" size={26} color={theme.textDim} />
                <Text style={styles.modalStateText}>Eklenebilecek arkadaş yok</Text>
              </View>
            ) : (
              <ScrollView style={styles.memberModalScroll}>
                {addableFriends.map(friend => (
                  <View key={friend.id} style={styles.friendRow}>
                    <View style={styles.friendAvatar}>
                      <Text style={styles.friendAvatarText}>
                        {(friend.name || friend.username || '?').charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View style={styles.friendInfo}>
                      <Text style={styles.friendName}>{friend.name || friend.username}</Text>
                      <Text style={styles.friendUsername}>@{friend.username}</Text>
                    </View>
                    <TouchableOpacity
                      style={styles.friendAddButton}
                      activeOpacity={0.78}
                      disabled={addingMemberId === friend.id}
                      onPress={() => addFriendToGroup(friend)}
                    >
                      {addingMemberId === friend.id ? (
                        <ActivityIndicator size="small" color="#07110d" />
                      ) : (
                        <Feather name="plus" size={17} color="#07110d" />
                      )}
                    </TouchableOpacity>
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      <Modal
        visible={expenseToDelete !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setExpenseToDelete(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.deleteConfirmModal}>
            <View style={styles.deleteConfirmIcon}>
              <Feather name="trash-2" size={22} color={theme.red} />
            </View>
            <Text style={styles.deleteConfirmTitle}>Harcamayı sil?</Text>
            <Text style={styles.deleteConfirmText}>
              Bu harcamayı silmek istediğinizden emin misiniz?
            </Text>
            <View style={styles.deleteConfirmActions}>
              <TouchableOpacity
                style={styles.deleteCancelButton}
                activeOpacity={0.78}
                onPress={() => setExpenseToDelete(null)}
                disabled={deletingExpenseId !== null}
              >
                <Text style={styles.deleteCancelText}>İptal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.deleteAcceptButton}
                activeOpacity={0.78}
                onPress={confirmDeleteExpense}
                disabled={deletingExpenseId !== null}
              >
                {deletingExpenseId !== null ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.deleteAcceptText}>Evet</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
    paddingBottom: 14,
    backgroundColor: theme.bg,
  },
  headerButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  groupPhoto: {
    width: 46,
    height: 46,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  groupPhotoImage: {
    width: '100%',
    height: '100%',
    borderRadius: 15,
  },
  groupPhotoBadge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: theme.accent,
    borderWidth: 2,
    borderColor: theme.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expiredBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 16,
    backgroundColor: theme.amber + '18',
    borderWidth: 1,
    borderColor: theme.amber + '44',
    marginBottom: 12,
  },
  expiredText: {
    flex: 1,
    color: theme.amber,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 17,
  },
  actionDisabled: {
    opacity: 0.4,
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
  },
  eyebrow: {
    color: theme.accent,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.3,
  },
  headerTitle: {
    color: theme.text,
    fontSize: 24,
    fontWeight: '900',
    marginTop: 2,
  },
  content: {
    paddingHorizontal: 18,
    paddingBottom: 34,
  },
  summaryCard: {
    borderRadius: 24,
    padding: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    marginBottom: 14,
  },
  summaryLabel: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  summaryAmount: {
    color: '#fff',
    fontSize: 34,
    fontWeight: '900',
    marginTop: 6,
  },
  summaryFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 16,
  },
  summaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
  },
  summaryPillText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '800',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 22,
  },
  primaryAction: {
    flex: 1,
    minHeight: 54,
    borderRadius: 18,
    backgroundColor: '#fff',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryActionText: {
    color: '#063826',
    fontSize: 14,
    fontWeight: '900',
  },
  secondaryAction: {
    flex: 1,
    minHeight: 54,
    borderRadius: 18,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  secondaryActionText: {
    color: theme.text,
    fontSize: 14,
    fontWeight: '900',
  },
  memberPanel: {
    backgroundColor: '#141414',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#303030',
    padding: 14,
    marginBottom: 18,
  },
  memberPanelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 12,
  },
  memberPanelTitle: {
    color: theme.text,
    fontSize: 15,
    fontWeight: '900',
  },
  memberPanelSub: {
    color: theme.textSub,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 3,
  },
  memberAddButton: {
    minHeight: 36,
    borderRadius: 18,
    backgroundColor: theme.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
  memberAddButtonText: {
    color: '#07110d',
    fontSize: 12,
    fontWeight: '900',
  },
  memberChips: {
    gap: 8,
    paddingRight: 6,
  },
  memberChip: {
    minHeight: 36,
    borderRadius: 18,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingLeft: 6,
    paddingRight: 12,
  },
  memberChipAdmin: {
    backgroundColor: theme.accentDim,
    borderColor: theme.accent + '55',
  },
  memberChipText: {
    color: theme.text,
    fontSize: 12,
    fontWeight: '800',
  },
  memberAdminText: {
    color: theme.accent,
    fontSize: 9,
    fontWeight: '900',
    marginTop: 1,
  },
  badgePanel: {
    backgroundColor: '#141414',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#303030',
    padding: 14,
    marginBottom: 18,
  },
  badgePanelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  badgePanelTitle: {
    color: theme.text,
    fontSize: 15,
    fontWeight: '900',
  },
  badgePanelSub: {
    color: theme.textSub,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 3,
  },
  badgeGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  weeklyBadgeCard: {
    flex: 1,
    minHeight: 132,
    borderRadius: 18,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 12,
  },
  weeklyBadgeIcon: {
    width: 38,
    height: 38,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  weeklyBadgeTitle: {
    color: theme.text,
    fontSize: 13,
    fontWeight: '900',
  },
  weeklyBadgeRecipient: {
    color: theme.textSub,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 5,
  },
  weeklyBadgeAmount: {
    color: theme.accent,
    fontSize: 14,
    fontWeight: '900',
    marginTop: 8,
  },
  badgeEmpty: {
    minHeight: 62,
    borderRadius: 16,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  badgeEmptyText: {
    color: theme.textSub,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: {
    color: theme.text,
    fontSize: 17,
    fontWeight: '900',
  },
  sectionCount: {
    color: theme.accent,
    fontSize: 13,
    fontWeight: '900',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: theme.accent + '18',
    overflow: 'hidden',
  },
  expenseCard: {
    minHeight: 76,
    backgroundColor: theme.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: theme.border,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    marginBottom: 10,
  },
  expenseIcon: {
    width: 42,
    height: 42,
    borderRadius: 15,
    backgroundColor: theme.accent + '18',
    borderWidth: 1,
    borderColor: theme.accent + '33',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  expenseInfo: {
    flex: 1,
    minWidth: 0,
  },
  expenseTitle: {
    color: theme.text,
    fontSize: 15,
    fontWeight: '900',
  },
  expenseMeta: {
    color: theme.textSub,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
  },
  expenseShareText: {
    color: theme.accent,
    fontSize: 11,
    fontWeight: '700',
    marginTop: 3,
  },
  expenseRight: {
    alignItems: 'flex-end',
    marginLeft: 10,
  },
  expenseActions: {
    flexDirection: 'row',
    gap: 6,
  },
  editButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: theme.accentGlow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expenseAmount: {
    color: theme.accent,
    fontSize: 15,
    fontWeight: '900',
    marginBottom: 8,
  },
  deleteButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: theme.redGlow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingState: {
    alignItems: 'center',
    paddingVertical: 48,
  },
  loadingText: {
    color: theme.textSub,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 12,
  },
  emptyCard: {
    minHeight: 200,
    backgroundColor: theme.card,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  emptyIcon: {
    width: 66,
    height: 66,
    borderRadius: 22,
    backgroundColor: theme.accent + '18',
    borderWidth: 1,
    borderColor: theme.accent + '33',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyTitle: {
    color: theme.text,
    fontSize: 18,
    fontWeight: '900',
  },
  emptySub: {
    color: theme.textSub,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 8,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.68)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  memberModal: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '72%',
    borderRadius: 22,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalTitle: {
    color: theme.text,
    fontSize: 18,
    fontWeight: '900',
  },
  modalState: {
    minHeight: 130,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  modalStateText: {
    color: theme.textSub,
    fontSize: 13,
    fontWeight: '800',
  },
  memberModalScroll: {
    maxHeight: 420,
  },
  friendRow: {
    minHeight: 64,
    borderRadius: 17,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  friendAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.accent + '22',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  friendAvatarText: {
    color: theme.accent,
    fontSize: 15,
    fontWeight: '900',
  },
  friendInfo: {
    flex: 1,
    minWidth: 0,
  },
  friendName: {
    color: theme.text,
    fontSize: 14,
    fontWeight: '900',
  },
  friendUsername: {
    color: theme.textSub,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  friendAddButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteConfirmModal: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 24,
    backgroundColor: '#141414',
    borderWidth: 1,
    borderColor: '#343434',
    padding: 20,
    alignItems: 'center',
  },
  deleteConfirmIcon: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: theme.redGlow,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  deleteConfirmTitle: {
    color: theme.text,
    fontSize: 19,
    fontWeight: '900',
  },
  deleteConfirmText: {
    color: theme.textSub,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 8,
  },
  deleteConfirmActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
    width: '100%',
  },
  deleteCancelButton: {
    flex: 1,
    minHeight: 46,
    borderRadius: 16,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteCancelText: {
    color: theme.text,
    fontSize: 14,
    fontWeight: '900',
  },
  deleteAcceptButton: {
    flex: 1,
    minHeight: 46,
    borderRadius: 16,
    backgroundColor: '#991b1b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteAcceptText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '900',
  },
});
