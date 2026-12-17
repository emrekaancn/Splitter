import { useCallback, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet, Image,
  Modal, Alert, ActivityIndicator, Share, RefreshControl
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '../components/PhosphorIcon';
import Avatar from '../components/Avatar';
import { theme } from '../theme.js';
import { apiFetch } from '../api/client';
import { useAuth } from '../contexts/AuthContext';
import { getGroupIconOption, getGroupPhotoUri } from '../constants/groupIcons';
import { DEFAULT_CURRENCY } from '../constants/currencies';
import { formatMoney } from '../utils/money';

const { type, weight, space, radius } = theme;
const PREVIEW_LIMIT = 4;

const greetingFor = (date = new Date()) => {
  const hour = date.getHours();
  if (hour < 6) return 'İyi geceler';
  if (hour < 12) return 'Günaydın';
  if (hour < 18) return 'İyi günler';
  return 'İyi akşamlar';
};

// ── Net bakiye kartı ─────────────────────────────────────────────
const hasMovement = (total) => Number(total.receivable || 0) !== 0 || Number(total.payable || 0) !== 0;

function balanceHint(primary, others) {
  const net = Number(primary.net || 0);
  if (net > 0) return 'Sana ödenecek tutar, borcundan fazla';
  if (net < 0) return 'Ödemen gereken tutar, alacağından fazla';
  if (hasMovement(primary)) return 'Alacağın ve borcun eşit; gruplarda ayrı ayrı ödenmeli';
  if (others.some(hasMovement)) return `${primary.currency} cinsinden ödeştin`;
  return 'Herkesle ödeştin';
}

function NetBalanceCard({ totals = [], loading, error, onPress, onRetry }) {
  // Birden fazla para birimi varsa en çok açık grubu olan öne çıkar (backend sıralar); diğerleri altta listelenir.
  const [primary, ...others] = totals.length > 0
    ? totals
    : [{ currency: DEFAULT_CURRENCY, receivable: 0, payable: 0, net: 0 }];
  const net = Number(primary.net || 0);
  const hint = balanceHint(primary, others);

  if (error && !loading) {
    return (
      <TouchableOpacity activeOpacity={0.9} onPress={onRetry}>
        <LinearGradient colors={theme.gradients.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
          <Text style={styles.heroLabel}>Net durumun</Text>
          <View style={styles.heroError}>
            <Feather name="alert-circle" size={22} color={theme.text} />
            <Text style={styles.heroErrorTitle}>Bakiyeler yüklenemedi</Text>
            <Text style={styles.heroHint}>Bağlantını kontrol et ve tekrar dene.</Text>
          </View>
          <View style={styles.retryPill}>
            <Feather name="refresh-cw" size={14} color={theme.text} />
            <Text style={styles.retryPillText}>Tekrar dene</Text>
          </View>
        </LinearGradient>
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity activeOpacity={0.9} onPress={onPress}>
      <LinearGradient
        colors={theme.gradients.hero}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.hero}
      >
        <View style={styles.heroTop}>
          <Text style={styles.heroLabel}>Net durumun</Text>
          <View style={styles.heroLink}>
            <Text style={styles.heroLinkText}>Ayrıntılar</Text>
            <Feather name="chevron-right" size={14} color={theme.textOnDark} />
          </View>
        </View>

        {loading ? (
          <ActivityIndicator color={theme.text} style={styles.heroLoader} />
        ) : (
          <>
            <Text style={styles.heroAmount} numberOfLines={1} adjustsFontSizeToFit>
              {formatMoney(net, primary.currency, { signed: true })}
            </Text>
            <Text style={styles.heroHint}>{hint}</Text>
          </>
        )}

        <View style={styles.heroPills}>
          <View style={styles.heroPill}>
            <Feather name="arrow-down" size={14} color={theme.mint} />
            <View>
              <Text style={styles.heroPillLabel}>Alacağın</Text>
              <Text style={styles.heroPillValue}>{formatMoney(primary.receivable, primary.currency)}</Text>
            </View>
          </View>
          <View style={styles.heroPill}>
            <Feather name="arrow-up" size={14} color={theme.red} />
            <View>
              <Text style={styles.heroPillLabel}>Borcun</Text>
              <Text style={styles.heroPillValue}>{formatMoney(primary.payable, primary.currency)}</Text>
            </View>
          </View>
        </View>

        {others.map(total => (
          <Text key={total.currency} style={styles.heroOther}>
            {total.currency}: {formatMoney(total.net, total.currency, { signed: true })}
          </Text>
        ))}
      </LinearGradient>
    </TouchableOpacity>
  );
}

function LoadError({ message, onRetry }) {
  return (
    <View style={styles.empty}>
      <Feather name="alert-circle" size={22} color={theme.red} />
      <Text style={styles.emptyTitle}>{message}</Text>
      <TouchableOpacity style={styles.emptyButton} onPress={onRetry}>
        <Text style={styles.emptyButtonText}>Tekrar dene</Text>
      </TouchableOpacity>
    </View>
  );
}

function SectionHeader({ title, actionLabel, onAction }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {actionLabel && (
        <TouchableOpacity onPress={onAction} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Text style={styles.sectionAction}>{actionLabel}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

export default function DashboardScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();
  const userId = user?.id ?? user?.Id ?? user?.userId;
  const rootNavigation = navigation.getParent() ?? navigation;

  const [groups, setGroups] = useState([]);
  const [summary, setSummary] = useState(null);
  const [summaryError, setSummaryError] = useState(false);
  const [groupsError, setGroupsError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [friends, setFriends] = useState([]);
  const [friendRequests, setFriendRequests] = useState([]);
  const [friendsLoading, setFriendsLoading] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const [friendCenterVisible, setFriendCenterVisible] = useState(false);
  const [friendRequestsVisible, setFriendRequestsVisible] = useState(false);
  const [friendsListVisible, setFriendsListVisible] = useState(false);

  const firstName = (user?.name || user?.username || '').trim().split(' ')[0];
  const people = summary?.people || [];
  const groupBalances = Object.fromEntries((summary?.groups || []).map(g => [g.groupId, g]));
  // Önce aktif gruplar, sonra açık bakiyesi olanlar (ödeşilmiş gruplar altta). Farklı para birimindeki
  // tutarlar karşılaştırılamayacağı için büyüklüğe göre sıralanmaz.
  const hasOpenBalance = (group) => Number(groupBalances[group.id]?.balance || 0) !== 0;
  const sortedGroups = [...groups].sort((a, b) =>
    Number(Boolean(a.isExpired)) - Number(Boolean(b.isExpired)) ||
    Number(hasOpenBalance(b)) - Number(hasOpenBalance(a)) ||
    String(a.name || '').localeCompare(String(b.name || ''), 'tr'));

  // ── Veri ──────────────────────────────────────────────────────
  // İki istek: grup listesi + tüm bakiyelerin özeti. Ekran her odaklandığında yenilenir.
  const loadDashboard = async () => {
    if (!userId) return;

    const [groupsResult, summaryResult] = await Promise.allSettled([
      apiFetch(`/api/Split/users/${userId}/groups`),
      apiFetch('/api/me/balances'),
    ]);

    // Hata durumunda eski veri gösterilmez: "borcun yok" / "grubun yok" gibi yanıltıcı boş durumlar yerine hata kartı çıkar.
    if (groupsResult.status === 'fulfilled') {
      setGroups(Array.isArray(groupsResult.value) ? groupsResult.value : []);
      setGroupsError(false);
    } else {
      setGroupsError(true);
    }
    if (summaryResult.status === 'fulfilled') {
      setSummary(summaryResult.value);
      setSummaryError(false);
    } else {
      setSummaryError(true);
    }
    setLoading(false);
    setRefreshing(false);
  };

  useFocusEffect(useCallback(() => {
    loadDashboard();
    fetchFriendRequests();
  }, [userId]));

  useEffect(() => {
    fetchFriends();
  }, [userId]);

  const fetchFriends = async () => {
    if (!userId) return;
    setFriendsLoading(true);
    try {
      const data = await apiFetch(`/api/friends/list/${userId}`);
      setFriends(Array.isArray(data) ? data : []);
    } catch (error) {
      console.log('Friends load error:', error);
    } finally {
      setFriendsLoading(false);
    }
  };

  const fetchFriendRequests = async () => {
    if (!userId) return;
    try {
      const data = await apiFetch(`/api/friends/requests/${userId}`);
      setFriendRequests(Array.isArray(data) ? data : []);
    } catch (error) {
      console.log('Friend requests load error:', error);
    }
  };

  const respondToFriendRequest = async (friendshipId, action) => {
    try {
      await apiFetch(`/api/friends/${action}/${friendshipId}`, {
        method: 'POST',
        errorMessage: 'İstek güncellenemedi.',
      });
      setFriendRequests(prev => prev.filter(request => request.id !== friendshipId));
      await Promise.all([fetchFriendRequests(), fetchFriends()]);
    } catch (error) {
      Alert.alert('Hata', error.message || 'İstek güncellenemedi.');
    }
  };

  // ── Gezinme ───────────────────────────────────────────────────
  const openBalances = () => rootNavigation.navigate('Balances');
  const openAddExpense = () => rootNavigation.navigate('AddExpense');
  const openGroups = () => navigation.navigate('Groups');
  const openGroup = (group) => rootNavigation.navigate('GroupDetail', { groupId: group.id, groupName: group.name });

  const openPerson = (person) => {
    // Tek grupta borç/alacak varsa doğrudan o grubun Ödemeler ekranı, yoksa özet.
    if (person.groups?.length === 1) {
      rootNavigation.navigate('Transfers', { groupId: person.groups[0].groupId });
    } else {
      openBalances();
    }
  };

  const closeMenuAnd = (action) => () => {
    setMenuVisible(false);
    action();
  };

  const inviteFriends = async () => {
    try {
      await Share.share({ message: 'TripSplitter ile grup harcamalarını kolayca takip edelim.' });
    } catch {
      Alert.alert('Hata', 'Davet paylaşımı açılamadı.');
    }
  };

  const openFriendCenter = () => {
    fetchFriends();
    fetchFriendRequests();
    setFriendCenterVisible(true);
  };

  const confirmLogout = () => {
    setMenuVisible(false);
    Alert.alert('Çıkış yap', 'Hesabından çıkış yapmak istiyor musun?', [
      { text: 'İptal', style: 'cancel' },
      { text: 'Çıkış yap', style: 'destructive', onPress: logout },
    ]);
  };

  const menuItems = [
    { label: 'Profilim', icon: 'user', onPress: closeMenuAnd(() => rootNavigation.navigate('Account')) },
    { label: 'Arkadaşlar', icon: 'users', onPress: closeMenuAnd(openFriendCenter) },
    { label: 'Borç özeti', icon: 'wallet', onPress: closeMenuAnd(openBalances) },
    { label: 'Ayarlar ve gizlilik', icon: 'settings', onPress: closeMenuAnd(() => rootNavigation.navigate('Settings')) },
    { label: 'Arkadaşlarını davet et', icon: 'send', onPress: closeMenuAnd(inviteFriends) },
  ];

  // ── Satırlar ──────────────────────────────────────────────────
  const retryDashboard = () => {
    setLoading(true);
    loadDashboard();
  };

  const renderPerson = (person, index, list) => {
    const iOwe = person.amount < 0;
    const mutual = person.amount === 0; // gruplarda karşılıklı borç var, net sıfır
    const groupText = person.groups?.length === 1
      ? person.groups[0].groupName
      : `${person.groups?.length || 0} grupta`;
    const relation = mutual ? 'Karşılıklı borç' : iOwe ? 'Ona borçlusun' : 'Sana borçlu';

    return (
      <TouchableOpacity
        key={`${person.userId}-${person.currency}`}
        style={[styles.row, index === list.length - 1 && styles.rowLast]}
        activeOpacity={0.75}
        onPress={() => openPerson(person)}
      >
        <Avatar avatarKey={person.avatarKey} size={40} />
        <View style={styles.rowInfo}>
          <Text style={styles.rowTitle} numberOfLines={1}>{person.name}</Text>
          <Text style={styles.rowSub} numberOfLines={1}>
            {relation} · {groupText}
          </Text>
        </View>
        <Text style={[styles.rowAmount, mutual ? styles.neutral : iOwe ? styles.negative : styles.positive]}>
          {mutual ? 'Grup bazında' : formatMoney(Math.abs(person.amount), person.currency)}
        </Text>
      </TouchableOpacity>
    );
  };

  const renderGroup = (group, index, list) => {
    const iconOption = getGroupIconOption(group);
    const photoUri = getGroupPhotoUri(group);
    const balance = Number(groupBalances[group.id]?.balance || 0);
    const memberCount = group.memberCount ?? group.members?.length ?? 0;

    return (
      <TouchableOpacity
        key={group.id}
        style={[styles.row, index === list.length - 1 && styles.rowLast]}
        activeOpacity={0.75}
        onPress={() => openGroup(group)}
      >
        <View style={[styles.groupIcon, { backgroundColor: iconOption.color + '22', borderColor: iconOption.color + '55' }]}>
          {photoUri
            ? <Image source={{ uri: photoUri }} style={styles.groupPhoto} />
            : <Feather name={iconOption.icon} size={18} color={iconOption.color} />}
        </View>
        <View style={styles.rowInfo}>
          <Text style={styles.rowTitle} numberOfLines={1}>{group.name}</Text>
          <Text style={styles.rowSub} numberOfLines={1}>
            {memberCount} üye{group.isExpired ? ' · Süresi doldu' : ''}
          </Text>
        </View>
        <Text style={[
          styles.rowAmount,
          balance > 0 ? styles.positive : balance < 0 ? styles.negative : styles.neutral,
        ]}>
          {balance === 0 ? 'Ödeşildi' : formatMoney(balance, group.currency, { signed: true })}
        </Text>
      </TouchableOpacity>
    );
  };

  const renderFriendRow = (key, name, username, avatarKey, trailing) => (
    <View key={key} style={styles.friendRow}>
      <Avatar avatarKey={avatarKey} size={38} />
      <View style={styles.rowInfo}>
        <Text style={styles.rowTitle} numberOfLines={1}>{name || username}</Text>
        <Text style={styles.rowSub}>@{username}</Text>
      </View>
      {trailing}
    </View>
  );

  return (
    <View style={styles.container}>
      {/* Üst bar */}
      <View style={[styles.header, { paddingTop: insets.top + space.sm }]}>
        <TouchableOpacity style={styles.headerButton} onPress={() => setMenuVisible(true)}>
          <Feather name="menu" size={22} color={theme.text} />
        </TouchableOpacity>
        <View style={styles.headerCopy}>
          <Text style={styles.greeting}>{greetingFor()}</Text>
          <Text style={styles.headerName} numberOfLines={1}>{firstName || 'Hoş geldin'}</Text>
        </View>
        <TouchableOpacity style={styles.headerButton} onPress={openFriendCenter}>
          <Feather name="user-plus" size={20} color={theme.text} />
          {friendRequests.length > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{friendRequests.length > 9 ? '9+' : friendRequests.length}</Text>
            </View>
          )}
        </TouchableOpacity>
        <TouchableOpacity onPress={() => rootNavigation.navigate('Account')}>
          <Avatar avatarKey={user?.avatarKey} size={40} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); loadDashboard(); fetchFriendRequests(); }}
            tintColor={theme.accent}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        <NetBalanceCard
          totals={summary?.totals}
          loading={loading && !summary}
          error={summaryError}
          onPress={openBalances}
          onRetry={retryDashboard}
        />

        {summary?.pendingToConfirm > 0 && (
          <TouchableOpacity style={styles.pendingBanner} activeOpacity={0.8} onPress={openBalances}>
            <Feather name="clock" size={16} color={theme.amber} />
            <Text style={styles.pendingText}>
              {summary.pendingToConfirm} ödeme senin onayını bekliyor
            </Text>
            <Feather name="chevron-right" size={16} color={theme.amber} />
          </TouchableOpacity>
        )}

        <View style={styles.actions}>
          <TouchableOpacity style={[styles.action, styles.actionPrimary]} activeOpacity={0.85} onPress={openAddExpense}>
            <Feather name="plus" size={18} color={theme.onAccent} />
            <Text style={[styles.actionText, styles.actionTextPrimary]}>Harcama ekle</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.action} activeOpacity={0.85} onPress={openGroups}>
            <Feather name="users" size={18} color={theme.accent} />
            <Text style={styles.actionText}>Gruplarım</Text>
          </TouchableOpacity>
        </View>

        <SectionHeader
          title="Kime ne borçlusun"
          actionLabel={people.length > 0 ? 'Tümünü gör' : null}
          onAction={openBalances}
        />
        <View style={styles.card}>
          {loading && !summary ? (
            <ActivityIndicator color={theme.accent} style={styles.cardLoader} />
          ) : summaryError ? (
            <LoadError message="Borç listesi yüklenemedi" onRetry={retryDashboard} />
          ) : people.length === 0 ? (
            <View style={styles.empty}>
              <Feather name="check-circle" size={22} color={theme.accent} />
              <Text style={styles.emptyTitle}>Herkesle ödeştin</Text>
              <Text style={styles.emptySub}>Kimseye borcun yok, kimsenin de sana borcu yok.</Text>
            </View>
          ) : (
            people.slice(0, PREVIEW_LIMIT).map(renderPerson)
          )}
        </View>

        <SectionHeader
          title="Gruplarım"
          actionLabel={groups.length > 0 ? 'Tümü' : null}
          onAction={openGroups}
        />
        <View style={styles.card}>
          {loading && groups.length === 0 ? (
            <ActivityIndicator color={theme.accent} style={styles.cardLoader} />
          ) : groupsError ? (
            <LoadError message="Gruplar yüklenemedi" onRetry={retryDashboard} />
          ) : groups.length === 0 ? (
            <View style={styles.empty}>
              <Feather name="users" size={22} color={theme.textSub} />
              <Text style={styles.emptyTitle}>Henüz grubun yok</Text>
              <Text style={styles.emptySub}>Bir grup oluşturup arkadaşlarını ekleyerek başla.</Text>
              <TouchableOpacity style={styles.emptyButton} onPress={openGroups}>
                <Text style={styles.emptyButtonText}>Grup oluştur</Text>
              </TouchableOpacity>
            </View>
          ) : (
            sortedGroups.slice(0, PREVIEW_LIMIT).map(renderGroup)
          )}
        </View>
      </ScrollView>

      {/* Menü */}
      <Modal visible={menuVisible} transparent animationType="fade" onRequestClose={() => setMenuVisible(false)}>
        <View style={styles.drawerOverlay}>
          <TouchableOpacity style={styles.drawerBackdrop} activeOpacity={1} onPress={() => setMenuVisible(false)} />
          <View style={[styles.drawer, { paddingTop: insets.top + space.lg }]}>
            <View style={styles.drawerHeader}>
              <View>
                <Text style={styles.drawerEyebrow}>TRIPSPLITTER</Text>
                <Text style={styles.drawerTitle}>Menü</Text>
              </View>
              <TouchableOpacity style={styles.headerButton} onPress={() => setMenuVisible(false)}>
                <Feather name="x" size={20} color={theme.text} />
              </TouchableOpacity>
            </View>

            <View style={styles.drawerUser}>
              <Avatar avatarKey={user?.avatarKey} size={44} />
              <View style={styles.rowInfo}>
                <Text style={styles.rowTitle} numberOfLines={1}>{user?.name || user?.username}</Text>
                <Text style={styles.rowSub} numberOfLines={1}>{user?.email}</Text>
              </View>
            </View>

            <ScrollView contentContainerStyle={styles.drawerList} showsVerticalScrollIndicator={false}>
              {menuItems.map(item => (
                <TouchableOpacity key={item.label} style={styles.drawerItem} activeOpacity={0.78} onPress={item.onPress}>
                  <Feather name={item.icon} size={20} color={theme.text} />
                  <Text style={styles.drawerItemText}>{item.label}</Text>
                  <Feather name="chevron-right" size={18} color={theme.textDim} />
                </TouchableOpacity>
              ))}
              <TouchableOpacity style={[styles.drawerItem, styles.drawerLogout]} activeOpacity={0.78} onPress={confirmLogout}>
                <Feather name="log-out" size={20} color={theme.red} />
                <Text style={[styles.drawerItemText, styles.negative]}>Çıkış yap</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Arkadaş merkezi */}
      <Modal visible={friendCenterVisible} transparent animationType="fade" onRequestClose={() => setFriendCenterVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modal}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Arkadaşlar</Text>
                <Text style={styles.modalSub}>Arkadaşlarını ve isteklerini yönet</Text>
              </View>
              <TouchableOpacity onPress={() => setFriendCenterVisible(false)}>
                <Feather name="x" size={20} color={theme.text} />
              </TouchableOpacity>
            </View>
            {[
              { label: 'Arkadaş ekle', icon: 'user-plus', onPress: () => { setFriendCenterVisible(false); rootNavigation.navigate('AddFriend'); } },
              { label: 'Gelen istekler', icon: 'inbox', count: friendRequests.length, onPress: () => { setFriendCenterVisible(false); setFriendRequestsVisible(true); } },
              { label: 'Arkadaş listem', icon: 'users', onPress: () => { setFriendCenterVisible(false); setFriendsListVisible(true); } },
            ].map(item => (
              <TouchableOpacity key={item.label} style={styles.modalAction} onPress={item.onPress}>
                <Feather name={item.icon} size={18} color={theme.accent} />
                <Text style={styles.modalActionText}>{item.label}</Text>
                {item.count > 0 && (
                  <View style={styles.inlineBadge}>
                    <Text style={styles.badgeText}>{item.count > 9 ? '9+' : item.count}</Text>
                  </View>
                )}
                <Feather name="chevron-right" size={16} color={theme.textDim} />
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>

      {/* Gelen istekler */}
      <Modal visible={friendRequestsVisible} transparent animationType="fade" onRequestClose={() => setFriendRequestsVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Gelen istekler</Text>
              <TouchableOpacity onPress={() => setFriendRequestsVisible(false)}>
                <Feather name="x" size={20} color={theme.text} />
              </TouchableOpacity>
            </View>
            {friendRequests.length === 0 ? (
              <View style={styles.empty}>
                <Feather name="inbox" size={22} color={theme.textDim} />
                <Text style={styles.emptySub}>Bekleyen arkadaşlık isteği yok</Text>
              </View>
            ) : (
              <ScrollView style={styles.modalScroll}>
                {friendRequests.map(request => renderFriendRow(
                  request.id,
                  request.requesterName,
                  request.requesterUsername,
                  request.requesterAvatarKey,
                  <View style={styles.requestActions}>
                    <TouchableOpacity style={styles.rejectButton} onPress={() => respondToFriendRequest(request.id, 'reject')}>
                      <Feather name="x" size={15} color={theme.text} />
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.acceptButton} onPress={() => respondToFriendRequest(request.id, 'accept')}>
                      <Feather name="check" size={15} color={theme.onAccent} />
                    </TouchableOpacity>
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Arkadaş listesi */}
      <Modal visible={friendsListVisible} transparent animationType="fade" onRequestClose={() => setFriendsListVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Arkadaş listem</Text>
              <TouchableOpacity onPress={() => setFriendsListVisible(false)}>
                <Feather name="x" size={20} color={theme.text} />
              </TouchableOpacity>
            </View>
            {friendsLoading ? (
              <ActivityIndicator color={theme.accent} style={styles.cardLoader} />
            ) : friends.length === 0 ? (
              <View style={styles.empty}>
                <Feather name="users" size={22} color={theme.textDim} />
                <Text style={styles.emptySub}>Henüz arkadaşın yok</Text>
              </View>
            ) : (
              <ScrollView style={styles.modalScroll}>
                {friends.map(friend => renderFriendRow(friend.id, friend.name, friend.username, friend.avatarKey, null))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.bg },

  // Üst bar
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingBottom: space.md,
  },
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCopy: { flex: 1, minWidth: 0, marginLeft: space.xs },
  greeting: { color: theme.textSub, fontSize: type.sm, fontWeight: weight.regular },
  headerName: { color: theme.text, fontSize: type.xxl, fontWeight: weight.bold },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: radius.pill,
    paddingHorizontal: space.xs,
    backgroundColor: theme.badge,
    borderWidth: 2,
    borderColor: theme.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: theme.white, fontSize: type.tiny, fontWeight: weight.bold },

  content: { paddingHorizontal: space.lg, paddingBottom: space.xxxl },

  // Net bakiye
  hero: {
    borderRadius: radius.xxl,
    padding: space.xl,
    borderWidth: 1,
    borderColor: theme.glassBorder,
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroLabel: { color: theme.textOnDark, fontSize: type.sm, fontWeight: weight.medium },
  heroLink: { flexDirection: 'row', alignItems: 'center', gap: space.xxs },
  heroLinkText: { color: theme.textOnDark, fontSize: type.sm, fontWeight: weight.medium },
  heroLoader: { marginVertical: space.xl },
  heroAmount: {
    color: theme.text,
    fontSize: type.display,
    fontWeight: weight.bold,
    marginTop: space.sm,
  },
  heroHint: { color: theme.textOnDark, fontSize: type.sm, fontWeight: weight.regular, marginTop: space.xs },
  heroPills: { flexDirection: 'row', gap: space.sm, marginTop: space.lg },
  heroPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: theme.glass,
  },
  heroPillLabel: { color: theme.textOnDarkDim, fontSize: type.xs, fontWeight: weight.medium },
  heroPillValue: { color: theme.text, fontSize: type.base, fontWeight: weight.bold, marginTop: space.xxs },
  heroError: { alignItems: 'flex-start', gap: space.xs, marginTop: space.md },
  heroErrorTitle: { color: theme.text, fontSize: type.xl, fontWeight: weight.bold },
  retryPill: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    alignItems: 'center',
    gap: space.xs,
    marginTop: space.lg,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    backgroundColor: theme.glass,
  },
  retryPillText: { color: theme.text, fontSize: type.md, fontWeight: weight.bold },
  heroOther: { color: theme.textOnDark, fontSize: type.sm, fontWeight: weight.medium, marginTop: space.sm },

  pendingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginTop: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: theme.amber + '18',
    borderWidth: 1,
    borderColor: theme.amber + '44',
  },
  pendingText: { flex: 1, color: theme.amber, fontSize: type.md, fontWeight: weight.medium },

  // Hızlı işlemler
  actions: { flexDirection: 'row', gap: space.sm, marginTop: space.lg },
  action: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    borderRadius: radius.lg,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
  },
  actionPrimary: { backgroundColor: theme.accent, borderColor: theme.accent },
  actionText: { color: theme.text, fontSize: type.base, fontWeight: weight.bold },
  actionTextPrimary: { color: theme.onAccent },

  // Bölümler
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: space.xxl,
    marginBottom: space.sm,
  },
  sectionTitle: { color: theme.text, fontSize: type.lg, fontWeight: weight.bold },
  sectionAction: { color: theme.accent, fontSize: type.md, fontWeight: weight.medium },
  card: {
    backgroundColor: theme.card,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: theme.border,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  cardLoader: { marginVertical: space.xl },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.border,
  },
  rowLast: { borderBottomWidth: 0 },
  rowInfo: { flex: 1, minWidth: 0 },
  rowTitle: { color: theme.text, fontSize: type.base, fontWeight: weight.bold },
  rowSub: { color: theme.textSub, fontSize: type.sm, fontWeight: weight.regular, marginTop: space.xxs },
  rowAmount: { fontSize: type.base, fontWeight: weight.bold },
  positive: { color: theme.accent },
  negative: { color: theme.red },
  neutral: { color: theme.textSub },
  groupIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  groupPhoto: { width: '100%', height: '100%' },
  empty: { alignItems: 'center', paddingVertical: space.xl, paddingHorizontal: space.lg, gap: space.xs },
  emptyTitle: { color: theme.text, fontSize: type.base, fontWeight: weight.bold, marginTop: space.xs },
  emptySub: { color: theme.textSub, fontSize: type.sm, fontWeight: weight.regular, textAlign: 'center' },
  emptyButton: {
    marginTop: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    backgroundColor: theme.accent,
  },
  emptyButtonText: { color: theme.onAccent, fontSize: type.md, fontWeight: weight.bold },

  // Menü
  drawerOverlay: { flex: 1, flexDirection: 'row' },
  drawerBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: theme.overlay },
  drawer: {
    width: '82%',
    maxWidth: 340,
    backgroundColor: theme.surface,
    borderRightWidth: 1,
    borderRightColor: theme.border,
    paddingHorizontal: space.lg,
  },
  drawerHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  drawerEyebrow: { color: theme.accent, fontSize: type.xs, fontWeight: weight.bold, letterSpacing: 1.2 },
  drawerTitle: { color: theme.text, fontSize: type.h2, fontWeight: weight.bold, marginTop: space.xxs },
  drawerUser: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginTop: space.xl,
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
  },
  drawerList: { paddingVertical: space.lg, gap: space.xs },
  drawerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    paddingHorizontal: space.sm,
    borderRadius: radius.md,
  },
  drawerItemText: { flex: 1, color: theme.text, fontSize: type.base, fontWeight: weight.medium },
  drawerLogout: { marginTop: space.lg, borderTopWidth: 1, borderTopColor: theme.border, paddingTop: space.lg },

  // Pencereler
  modalBackdrop: {
    flex: 1,
    backgroundColor: theme.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.xl,
  },
  modal: {
    width: '100%',
    maxWidth: 400,
    maxHeight: '75%',
    borderRadius: radius.xxl,
    backgroundColor: theme.modal,
    borderWidth: 1,
    borderColor: theme.borderStrong,
    padding: space.xl,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: space.md,
  },
  modalTitle: { color: theme.text, fontSize: type.xl, fontWeight: weight.bold },
  modalSub: { color: theme.textSub, fontSize: type.sm, fontWeight: weight.regular, marginTop: space.xxs },
  modalScroll: { maxHeight: 420 },
  modalAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.border,
  },
  modalActionText: { flex: 1, color: theme.text, fontSize: type.base, fontWeight: weight.medium },
  inlineBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: radius.pill,
    paddingHorizontal: space.xs,
    backgroundColor: theme.badge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  friendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
  },
  requestActions: { flexDirection: 'row', gap: space.sm },
  rejectButton: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptButton: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: theme.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
