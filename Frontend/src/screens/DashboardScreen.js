import { useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  Dimensions, ImageBackground, Modal, Alert, ActivityIndicator, Share
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '../theme.js';
import { FRIENDS_API_URL, SPLIT_API_URL } from '../api/config';
import { useAuth } from '../contexts/AuthContext';

const API = SPLIT_API_URL;
const { width } = Dimensions.get('window');
const GROUP_ICON_PREFIX = 'group-icon:';
const GROUP_ICON_OPTIONS = [
  { key: 'travel', label: 'Seyahat', icon: 'airplane', iconSet: 'MaterialCommunityIcons', color: '#5cc8ff' },
  { key: 'home', label: 'Ev', icon: 'home', color: '#ffb347' },
  { key: 'work', label: 'İş', icon: 'briefcase', color: '#8f9bff' },
  { key: 'friends', label: 'Arkadaş', icon: 'users', color: '#00c17c' },
  { key: 'couple', label: 'Partner', icon: 'heart', color: '#ff5c87' },
  { key: 'school', label: 'Okul', icon: 'book-open', color: '#c78cff' },
  { key: 'shopping', label: 'Alışveriş', icon: 'shopping-bag', color: '#ff8f5c' },
  { key: 'event', label: 'Etkinlik', icon: 'music', color: '#ffd166' },
  { key: 'other', label: 'Other', icon: 'circle', color: '#b8b8b8' },
];

const GroupTypeIcon = ({ option, size, color }) => {
  if (option.iconSet === 'MaterialCommunityIcons') {
    return <MaterialCommunityIcons name={option.icon} size={size} color={color} />;
  }

  return <Feather name={option.icon} size={size} color={color} />;
};

const getGroupIconOption = (group) => {
  const description = group?.description || group?.Description || '';
  if (description.startsWith(GROUP_ICON_PREFIX)) {
    const key = description.replace(GROUP_ICON_PREFIX, '');
    return GROUP_ICON_OPTIONS.find(option => option.key === key) || GROUP_ICON_OPTIONS[3];
  }

  const name = (group?.name || '').toLocaleLowerCase('tr-TR');
  if (/(tatil|seyahat|gezi|trip|travel|uçak|otel|italya)/.test(name)) return GROUP_ICON_OPTIONS[0];
  if (/(ev|home|kira|apartman|oda)/.test(name)) return GROUP_ICON_OPTIONS[1];
  if (/(iş|work|ofis|office|şirket|ekip)/.test(name)) return GROUP_ICON_OPTIONS[2];
  if (/(okul|school|ders|kurs)/.test(name)) return GROUP_ICON_OPTIONS.find(option => option.key === 'school');
  return GROUP_ICON_OPTIONS[3];
};

// Simple Balance Card with premium green gradient
function BalanceCard({ balance, onAddExpense }) {
  return (
    <LinearGradient
      colors={['#006644', '#00a878', '#00c17c', '#00d488', '#00e5a0', '#00f7a6']}
      style={styles.balanceCard}
    >
      <View style={styles.balanceContent}>
        <Text style={styles.balanceLabel}>TOPLAM BAKİYE</Text>
        <Text style={styles.balanceAmount}>₺{balance.toFixed(2)}</Text>
        <TouchableOpacity style={styles.addExpenseBtn} onPress={onAddExpense}>
          <Feather name="plus" size={20} color="#fff" />
          <Text style={styles.addExpenseText}>HARCAMA EKLE</Text>
        </TouchableOpacity>
      </View>
    </LinearGradient>
  );
}

// Receivables & Payables kartı — yeşil gradient, tam genişlik
function ReceivablesCard({ receivables, payables }) {
  return (
    <View style={localStyles.receivablesWrapper}>
      <ImageBackground
        source={require('../../assets/receivables-bg.png')}
        style={localStyles.receivablesCard}
        imageStyle={localStyles.receivablesBackgroundImage}
      >
        <View style={localStyles.receivablesOverlay}>
          <View style={localStyles.receivablesContent}>
            <View style={localStyles.receivablesLeft}>
              <View style={localStyles.receivablesHeader}>
                <Text style={localStyles.cardLabel}>ALACAK & BORÇ</Text>
              </View>
              <View style={localStyles.balancesColumn}>
                <View>
                  <Text style={localStyles.balanceLabel}>Sana ödenecek</Text>
                  <Text style={[localStyles.balanceAmount, { color: theme.accent }]}>
                    +₺{receivables.toFixed(2)}
                  </Text>
                </View>
                <View style={localStyles.balanceItemSecond}>
                  <Text style={localStyles.balanceLabel}>Senin ödeyeceğin</Text>
                  <Text style={[localStyles.balanceAmount, { color: theme.red }]}>
                    -₺{Math.abs(payables).toFixed(2)}
                  </Text>
                </View>
              </View>
            </View>
            <View style={localStyles.receivablesRight}>
              <LinearGradient
                colors={['rgba(6, 38, 26, 0.82)', 'rgba(3, 18, 12, 0.66)', 'rgba(0, 193, 124, 0.12)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={localStyles.netSummary}
              >
                <View style={[
                  localStyles.netIcon,
                  receivables + payables >= 0 ? localStyles.netIconPositive : localStyles.netIconNegative
                ]}>
                <Feather
                  name={receivables + payables >= 0 ? 'trending-up' : 'trending-down'}
                  size={18}
                  color="#fff"
                />
                </View>
                <Text style={localStyles.netSummaryLabel}>Net durum</Text>
                <Text style={[
                  localStyles.netSummaryValue,
                  receivables + payables >= 0 ? localStyles.netPositive : localStyles.netNegative
                ]}>
                  {receivables + payables >= 0 ? '+' : '-'}₺{Math.abs(receivables + payables).toFixed(2)}
                </Text>
              </LinearGradient>
            </View>
          </View>
        </View>
      </ImageBackground>
    </View>
  );
}

// Favorites — halfCard boyutunda, MyGroups ile aynı stil
function FavoritesCard({ favorites, onMenu, onItemPress }) {
  return (
    <View style={localStyles.halfCard}>
      <View style={localStyles.cardHeader}>
        <Text style={localStyles.cardLabelDark}>FAVORITES</Text>
        <TouchableOpacity onPress={onMenu}>
          <Feather name="more-vertical" size={18} color={theme.textSub} />
        </TouchableOpacity>
      </View>
      {favorites.length === 0 ? (
        <View style={localStyles.favoriteEmpty}>
          <Feather name="star" size={20} color={theme.textDim} />
          <Text style={localStyles.favoriteEmptyText}>Henüz favori yok</Text>
        </View>
      ) : (
        favorites.slice(0, 3).map((fav) => (
          <TouchableOpacity
            key={fav.id}
            style={localStyles.groupRow}
            onPress={() => onItemPress?.(fav)}
            activeOpacity={0.7}
          >
            <View style={[localStyles.groupThumb, { backgroundColor: theme.accent + '22' }]}>
              <Feather name="user" size={16} color={theme.accent} />
            </View>
            <View style={localStyles.groupInfo}>
              <Text style={localStyles.groupName}>{fav.name}</Text>
              <Text style={localStyles.groupMembers}>@{fav.username}</Text>
            </View>
            <Feather name="star" size={14} color={theme.accent} />
          </TouchableOpacity>
        ))
      )}
    </View>
  );
}

// Add Expense kartı — sabit, sade
function AddExpenseCard({ onPress }) {
  return (
    <TouchableOpacity
      style={[localStyles.halfCard, localStyles.addExpenseCard]}
      onPress={onPress}
      activeOpacity={0.8}
    >
      <Text style={localStyles.cardLabelDark}>ADD EXPENSE</Text>
      <View style={localStyles.addExpenseBody}>
        <View style={localStyles.addExpenseCircle}>
          <Feather name="plus" size={52} color="rgba(255,255,255,0.7)" />
        </View>
      </View>
    </TouchableOpacity>
  );
}

// Frequent Users — en çok transaction yapılan kullanıcılar
function FrequentUsersCard({ users = [], onMenu, onUserPress }) {
  return (
    <View style={[localStyles.halfCard, localStyles.frequentUsersCard]}>
      <View style={localStyles.cardHeader}>
        <Text style={localStyles.cardLabelDark}>SIK KULLANILANLAR</Text>
        <TouchableOpacity onPress={onMenu}>
          <Feather name="more-vertical" size={18} color={theme.textSub} />
        </TouchableOpacity>
      </View>
      
      {users.length === 0 ? (
        <View style={localStyles.emptyContainer}>
          <Feather name="users" size={24} color={theme.textDim} />
          <Text style={localStyles.emptyText}>Henüz sık kullanılan yok</Text>
        </View>
      ) : (
        users.slice(0, 3).map((frequentUser) => {
          const displayName = frequentUser.name || frequentUser.username || 'Kullanıcı';

          return (
          <TouchableOpacity
            key={frequentUser.id}
            style={localStyles.frequentUserRow}
            onPress={() => onUserPress?.(frequentUser)}
            activeOpacity={0.7}
          >
            <View style={[localStyles.userThumb, { backgroundColor: theme.accent + '22' }]}>
              <Text style={[localStyles.userThumbText, { color: theme.accent }]}>
                {displayName.charAt(0).toUpperCase()}
              </Text>
            </View>
            <View style={localStyles.userInfo}>
              <Text style={localStyles.userName}>{displayName}</Text>
              <View style={localStyles.userStats}>
                <Text style={localStyles.transactionCount}>@{frequentUser.username}</Text>
              </View>
              <Text style={localStyles.lastTransaction}>Sık kullanılan kişi</Text>
            </View>
            <View style={localStyles.userBadge}>
              <Feather name="zap" size={12} color={theme.accent} />
            </View>
          </TouchableOpacity>
          );
        })
      )}
    </View>
  );
}

// My Groups
function MyGroupsCard({ groups, onGroupPress, onMenu }) {
  const displayGroups = groups.slice(0, 3).map((g) => ({
    id: g.id,
    name: g.name,
    members: g.members?.length ?? 0,
    fund: null,
    description: g.description || g.Description,
  }));

  return (
    <View style={[localStyles.halfCard, localStyles.groupsCard]}>
      <View style={localStyles.cardHeader}>
        <Text style={localStyles.cardLabelDark}>MY GROUPS</Text>
        <TouchableOpacity onPress={onMenu}>
          <Feather name="more-vertical" size={18} color={theme.textSub} />
        </TouchableOpacity>
      </View>
      {displayGroups.length === 0 ? (
        <View style={localStyles.groupEmpty}>
          <Feather name="users" size={22} color={theme.textDim} />
          <Text style={localStyles.groupEmptyTitle}>Henüz grup yok</Text>
          <Text style={localStyles.groupEmptySub}>Groups sekmesinden yeni grup oluşturabilirsin.</Text>
        </View>
      ) : (
        displayGroups.map((g) => {
          const iconOption = getGroupIconOption(g);
          const accent = iconOption.color || theme.accent;

          return (
            <TouchableOpacity
              key={g.id}
              style={localStyles.groupRow}
              onPress={() => onGroupPress && onGroupPress(g)}
              activeOpacity={0.7}
            >
              <View style={[localStyles.groupThumb, { backgroundColor: accent + '22' }]}>
                <GroupTypeIcon option={iconOption} size={16} color={accent} />
              </View>
              <View style={localStyles.groupInfo}>
                <Text style={localStyles.groupName}>{g.name}</Text>
                <Text style={localStyles.groupMembers}>{g.members} üye</Text>
                {g.fund && (
                  <View style={localStyles.fundRow}>
                    <View style={localStyles.fundBar}>
                      <View
                        style={[
                          localStyles.fundBarFill,
                          { width: `${(g.fund.current / g.fund.target) * 100}%` },
                        ]}
                      />
                    </View>
                    <Text style={localStyles.fundText}>
                      Travel Fund: ${g.fund.current.toLocaleString()}/${g.fund.target.toLocaleString()}
                    </Text>
                  </View>
                )}
              </View>
            </TouchableOpacity>
          );
        })
      )}
    </View>
  );
}


export default function DashboardScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();
  const [groups, setGroups] = useState([]);
  const [friends, setFriends] = useState([]);
  const [friendRequests, setFriendRequests] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [frequentUsers, setFrequentUsers] = useState([]);
  const [mainMenuVisible, setMainMenuVisible] = useState(false);
  const [friendCenterVisible, setFriendCenterVisible] = useState(false);
  const [friendRequestsVisible, setFriendRequestsVisible] = useState(false);
  const [friendsListVisible, setFriendsListVisible] = useState(false);
  const [favoritesMenuVisible, setFavoritesMenuVisible] = useState(false);
  const [favoritePickerVisible, setFavoritePickerVisible] = useState(false);
  const [favoriteDeleteVisible, setFavoriteDeleteVisible] = useState(false);
  const [frequentPickerVisible, setFrequentPickerVisible] = useState(false);
  const [friendsLoading, setFriendsLoading] = useState(false);
  const [receivables, setReceivables] = useState(0);
  const [payables, setPayables] = useState(0);
  const profileInitial = (user?.name || user?.username || 'K').trim().charAt(0).toUpperCase();
  const favoritesStorageKey = `dashboard_favorites_${user?.id || user?.email || 'local'}`;
  const frequentUsersStorageKey = `dashboard_frequent_users_${user?.id || user?.email || 'local'}`;

  useEffect(() => {
    fetchGroupsAndBalances();
  }, [user?.id]);

  useEffect(() => {
    loadFavorites();
    loadFrequentUsers();
    fetchFriends();
    fetchFriendRequests();
  }, [user?.id]);

  const loadFavorites = async () => {
    try {
      const storedFavorites = await AsyncStorage.getItem(favoritesStorageKey);
      setFavorites(storedFavorites ? JSON.parse(storedFavorites) : []);
    } catch (error) {
      console.log('Favorites load error:', error);
      setFavorites([]);
    }
  };

  const persistFavorites = async (nextFavorites) => {
    setFavorites(nextFavorites);
    await AsyncStorage.setItem(favoritesStorageKey, JSON.stringify(nextFavorites));
  };

  const loadFrequentUsers = async () => {
    try {
      const storedUsers = await AsyncStorage.getItem(frequentUsersStorageKey);
      setFrequentUsers(storedUsers ? JSON.parse(storedUsers) : []);
    } catch (error) {
      console.log('Frequent users load error:', error);
      setFrequentUsers([]);
    }
  };

  const persistFrequentUsers = async (nextUsers) => {
    setFrequentUsers(nextUsers);
    await AsyncStorage.setItem(frequentUsersStorageKey, JSON.stringify(nextUsers));
  };

  const fetchFriends = async () => {
    const userId = user?.id ?? user?.Id ?? user?.userId;
    if (!userId) return;

    setFriendsLoading(true);
    try {
      const response = await fetch(`${FRIENDS_API_URL}/list/${userId}`);
      const data = await response.json();
      setFriends(Array.isArray(data) ? data : []);
    } catch (error) {
      console.log('Friends load error:', error);
    } finally {
      setFriendsLoading(false);
    }
  };

  const fetchFriendRequests = async () => {
    const userId = user?.id ?? user?.Id ?? user?.userId;
    if (!userId) {
      setFriendRequests([]);
      return;
    }

    try {
      const response = await fetch(`${FRIENDS_API_URL}/requests/${userId}`);
      const data = await response.json();
      setFriendRequests(Array.isArray(data) ? data : []);
    } catch (error) {
      console.log('Friend requests load error:', error);
    }
  };

  const fetchGroupsAndBalances = async () => {
    try {
      const userId = user?.id ?? user?.Id ?? user?.userId;
      if (!userId) {
        setGroups([]);
        setReceivables(0);
        setPayables(0);
        return;
      }

      const res = await fetch(`${API}/users/${userId}/groups`);
      const data = await res.json();
      const userGroups = Array.isArray(data) ? data : [];
      setGroups(userGroups);

      let totalReceivables = 0;
      let totalPayables = 0;
      for (const g of userGroups) {
        try {
          const balanceRes = await fetch(`${API}/groups/${g.id}/balance/${userId}`);
          if (!balanceRes.ok) continue;

          const result = await balanceRes.json();
          const balance = Number(result?.balance || 0);
          if (balance > 0) {
            totalReceivables += balance;
          } else if (balance < 0) {
            totalPayables += balance;
          }
        } catch (_) {}
      }

      setReceivables(totalReceivables);
      setPayables(totalPayables);
    } catch (_) {}
  };

  const handleAddExpense = () => {
    const rootNavigation = navigation.getParent() ?? navigation;
    rootNavigation.navigate('AddExpense');
  };

  const openGroupDetail = (groupId, groupName) => {
    const rootNavigation = navigation.getParent() ?? navigation;
    rootNavigation.navigate('GroupDetail', { groupId, groupName });
  };

  const handleFavoritePress = (favorite) => {
    navigation.navigate('Transfer');
  };

  const openFavoriteAdd = () => {
    setFavoritesMenuVisible(false);
    fetchFriends();
    setFavoritePickerVisible(true);
  };

  const openFavoriteDelete = () => {
    setFavoritesMenuVisible(false);
    setFavoriteDeleteVisible(true);
  };

  const openFrequentUserPicker = () => {
    fetchFriends();
    setFrequentPickerVisible(true);
  };

  const openFriendCenter = () => {
    fetchFriends();
    fetchFriendRequests();
    setFriendCenterVisible(true);
  };

  const openFriendRequests = () => {
    setFriendCenterVisible(false);
    fetchFriendRequests();
    setFriendRequestsVisible(true);
  };

  const openFriendsList = () => {
    setFriendCenterVisible(false);
    fetchFriends();
    setFriendsListVisible(true);
  };

  const goToAddFriend = () => {
    setFriendCenterVisible(false);
    const rootNavigation = navigation.getParent() ?? navigation;
    rootNavigation.navigate('AddFriend');
  };

  const respondToFriendRequest = async (friendshipId, action) => {
    try {
      const response = await fetch(`${FRIENDS_API_URL}/${action}/${friendshipId}`, {
        method: 'POST',
      });

      if (!response.ok) {
        Alert.alert('Hata', 'İstek güncellenemedi.');
        return;
      }

      setFriendRequests((prev) => prev.filter((request) => request.id !== friendshipId));
      await fetchFriendRequests();
      await fetchFriends();
      Alert.alert('Başarılı', action === 'accept' ? 'Arkadaşlık isteği kabul edildi.' : 'Arkadaşlık isteği reddedildi.');
    } catch (error) {
      Alert.alert('Hata', 'İstek güncellenemedi.');
    }
  };

  const addFavorite = async (friend) => {
    if (favorites.some((favorite) => favorite.id === friend.id)) {
      Alert.alert('Zaten favorilerde', `${friend.name} zaten favorilerinde.`);
      return;
    }

    try {
      await persistFavorites([...favorites, friend]);
      setFavoritePickerVisible(false);
      Alert.alert('Başarılı', `${friend.name} favorilere başarıyla eklendi.`);
    } catch (error) {
      Alert.alert('Hata', 'Favori eklenemedi.');
    }
  };

  const confirmRemoveFavorite = (favorite) => {
    Alert.alert(
      'Favoriden kaldır',
      `${favorite.name} kullanıcısını silmek istediğinizden emin misiniz?`,
      [
        { text: 'İptal', style: 'cancel' },
        {
          text: 'Evet',
          style: 'destructive',
          onPress: async () => {
            try {
              await persistFavorites(favorites.filter((item) => item.id !== favorite.id));
              Alert.alert('Başarılı', `${favorite.name} kullanıcısı başarıyla favorilerden kaldırıldı.`);
            } catch (error) {
              Alert.alert('Hata', 'Favori kaldırılamadı.');
            }
          },
        },
      ]
    );
  };

  const addFrequentUser = async (friend) => {
    const displayName = friend.name || friend.username || 'Kullanıcı';

    if (frequentUsers.some((frequentUser) => frequentUser.id === friend.id)) {
      Alert.alert('Zaten sık kullanılanlarda', `${displayName} zaten sık kullanılanlarda.`);
      return;
    }

    try {
      await persistFrequentUsers([...frequentUsers, friend]);
      setFrequentPickerVisible(false);
      Alert.alert('Başarılı', `${displayName} sık kullanılanlara başarıyla eklendi.`);
    } catch (error) {
      Alert.alert('Hata', 'Sık kullanılan kişi eklenemedi.');
    }
  };

  const openComingSoon = (title) => {
    setMainMenuVisible(false);
    Alert.alert(title, 'Bu bölüm yakında aktif olacak.');
  };

  const inviteFriends = async () => {
    setMainMenuVisible(false);
    try {
      await Share.share({
        message: 'Split ile grup harcamalarını kolayca takip edelim.',
      });
    } catch (error) {
      Alert.alert('Hata', 'Davet paylaşımı açılamadı.');
    }
  };

  const confirmLogout = () => {
    setMainMenuVisible(false);
    Alert.alert(
      'Çıkış yap',
      'Hesabından çıkış yapmak istiyor musun?',
      [
        { text: 'İptal', style: 'cancel' },
        {
          text: 'Çıkış Yap',
          style: 'destructive',
          onPress: logout,
        },
      ]
    );
  };

  const mainMenuItems = [
    {
      label: 'Ayarlar ve gizlilik',
      icon: 'settings',
      onPress: () => {
        setMainMenuVisible(false);
        const rootNavigation = navigation.getParent() ?? navigation;
        rootNavigation.navigate('Settings');
      },
    },
    { label: 'Davet et', icon: 'send', onPress: inviteFriends },
    { label: 'Yardım merkezi', icon: 'help-circle', onPress: () => openComingSoon('Yardım merkezi') },
    { label: 'Hakkımızda', icon: 'info', onPress: () => openComingSoon('Hakkımızda') },
    { label: 'Geri bildirim gönder', icon: 'message-square', onPress: () => openComingSoon('Geri bildirim gönder') },
  ];

  return (
    <View style={localStyles.container}>
      {/* Header */}
      <View style={[localStyles.header, { paddingTop: insets.top }]}>
        <TouchableOpacity style={localStyles.headerBtn} onPress={() => setMainMenuVisible(true)}>
          <Feather name="menu" size={24} color={theme.text} />
        </TouchableOpacity>
        <View style={localStyles.headerRight}>
          <TouchableOpacity 
  style={localStyles.friendBtn} 
  onPress={openFriendCenter}
>
  <View style={localStyles.friendIconContainer}>
    <Feather name="user" size={18} color={theme.text} />
    <View style={localStyles.friendPlus}>
      <Feather name="plus" size={8} color="#fff" />
    </View>
    {friendRequests.length > 0 && (
      <View style={localStyles.friendRequestBadge}>
        <Text style={localStyles.friendRequestBadgeText}>
          {friendRequests.length > 9 ? '9+' : friendRequests.length}
        </Text>
      </View>
    )}
  </View>

          </TouchableOpacity>
          <TouchableOpacity
            style={localStyles.profilePic}
            onPress={() => {
              const rootNavigation = navigation.getParent() ?? navigation;
              rootNavigation.navigate('Account');
            }}
          >
            <View style={localStyles.profilePicInner}>
              <Text style={localStyles.profilePicText}>{profileInitial}</Text>
            </View>
            <View style={localStyles.profileDot} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={localStyles.dashboardContent}>
        {/* 1. Receivables & Payables */}
        <ReceivablesCard
          receivables={receivables}
          payables={payables}
        />

        {/* 2. 2x2 Grid: Favorites, Add Expense, My Groups, Frequent Users */}
        <View style={localStyles.gridContainer}>
          <View style={localStyles.gridRow}>
            <FavoritesCard
              favorites={favorites}
              onMenu={() => setFavoritesMenuVisible(true)}
              onItemPress={handleFavoritePress}
            />
            <AddExpenseCard onPress={handleAddExpense} />
          </View>
          <View style={localStyles.gridRow}>
            <MyGroupsCard
              groups={groups}
              onGroupPress={(g) => {
                if (groups.length > 0 && g.id) {
                  openGroupDetail(g.id, g.name);
                }
              }}
              onMenu={() => navigation.navigate('Groups')}
            />
            <FrequentUsersCard
              users={frequentUsers}
              onMenu={openFrequentUserPicker}
              onUserPress={(user) => {
                // Navigate to user profile or transfer screen
                navigation.navigate('Transfer');
              }}
            />
          </View>
        </View>
      </View>

      <Modal
        visible={mainMenuVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setMainMenuVisible(false)}
      >
        <View style={localStyles.drawerOverlay}>
          <TouchableOpacity
            style={localStyles.drawerBackdrop}
            activeOpacity={1}
            onPress={() => setMainMenuVisible(false)}
          />
          <View style={[localStyles.drawerPanel, { paddingTop: insets.top + 14 }]}>
            <View style={localStyles.drawerHeader}>
              <View>
                <Text style={localStyles.drawerEyebrow}>SPLIT</Text>
                <Text style={localStyles.drawerTitle}>Menü</Text>
              </View>
              <TouchableOpacity
                style={localStyles.drawerClose}
                onPress={() => setMainMenuVisible(false)}
              >
                <Feather name="x" size={20} color={theme.text} />
              </TouchableOpacity>
            </View>

            <View style={localStyles.drawerUserCard}>
              <View style={localStyles.drawerAvatar}>
                <Text style={localStyles.drawerAvatarText}>{profileInitial}</Text>
              </View>
              <View style={localStyles.drawerUserInfo}>
                <Text style={localStyles.drawerUserName} numberOfLines={1}>
                  {user?.name || user?.username || 'Profilim'}
                </Text>
                <Text style={localStyles.drawerUserMail} numberOfLines={1}>
                  {user?.email || 'Hesap bilgileri'}
                </Text>
              </View>
            </View>

            <ScrollView
              style={localStyles.drawerList}
              contentContainerStyle={localStyles.drawerListContent}
              showsVerticalScrollIndicator={false}
            >
              {mainMenuItems.map((item) => (
                <TouchableOpacity
                  key={item.label}
                  style={localStyles.drawerItem}
                  activeOpacity={0.78}
                  onPress={item.onPress}
                >
                  <Feather name={item.icon} size={20} color="#fff" style={localStyles.drawerItemIcon} />
                  <Text style={localStyles.drawerItemText}>{item.label}</Text>
                  <Feather name="chevron-right" size={18} color={theme.textDim} />
                </TouchableOpacity>
              ))}

              <TouchableOpacity
                style={[localStyles.drawerItem, localStyles.drawerLogout]}
                activeOpacity={0.78}
                onPress={confirmLogout}
              >
                <Feather name="log-out" size={20} color="#fff" style={localStyles.drawerItemIcon} />
                <Text style={[localStyles.drawerItemText, localStyles.drawerLogoutText]}>
                  Çıkış yap
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={friendCenterVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setFriendCenterVisible(false)}
      >
        <View style={localStyles.modalBackdrop}>
          <View style={[localStyles.favoriteMenu, localStyles.friendCenterMenu]}>
            <View style={localStyles.favoriteModalHeader}>
              <View>
                <Text style={[localStyles.favoriteModalTitle, localStyles.friendCenterTitle]}>Arkadaş merkezi</Text>
                <Text style={[localStyles.favoriteMenuSub, localStyles.friendCenterSub]}>Arkadaşlarını ve isteklerini yönet</Text>
              </View>
              <TouchableOpacity onPress={() => setFriendCenterVisible(false)}>
                <Feather name="x" size={20} color="#fff" />
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              style={[localStyles.favoriteMenuAction, localStyles.friendCenterAction]}
              onPress={goToAddFriend}
            >
              <Feather name="user-plus" size={18} color="#ffffff" />
              <Text style={[localStyles.favoriteMenuText, localStyles.friendCenterActionText]}>Arkadaş ekle</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[localStyles.favoriteMenuAction, localStyles.friendCenterAction]}
              onPress={openFriendRequests}
            >
              <View style={localStyles.friendCenterIconWrap}>
                <Feather name="inbox" size={18} color="#ffffff" />
                {friendRequests.length > 0 && (
                  <View style={localStyles.friendCenterBadge}>
                    <Text style={localStyles.friendCenterBadgeText}>
                      {friendRequests.length > 9 ? '9+' : friendRequests.length}
                    </Text>
                  </View>
                )}
              </View>
              <Text style={[localStyles.favoriteMenuText, localStyles.friendCenterActionText]}>Gelen istekler</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[localStyles.favoriteMenuAction, localStyles.friendCenterAction]}
              onPress={openFriendsList}
            >
              <Feather name="users" size={18} color="#ffffff" />
              <Text style={[localStyles.favoriteMenuText, localStyles.friendCenterActionText]}>Arkadaş listem</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={localStyles.favoriteMenuCancel}
              onPress={() => setFriendCenterVisible(false)}
            >
              <Text style={[localStyles.favoriteMenuCancelText, localStyles.friendCenterCancelText]}>Kapat</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={friendRequestsVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setFriendRequestsVisible(false)}
      >
        <View style={localStyles.modalBackdrop}>
          <View style={localStyles.favoriteListModal}>
            <View style={localStyles.favoriteModalHeader}>
              <Text style={localStyles.favoriteModalTitle}>Gelen istekler</Text>
              <TouchableOpacity onPress={() => setFriendRequestsVisible(false)}>
                <Feather name="x" size={20} color={theme.text} />
              </TouchableOpacity>
            </View>
            {friendRequests.length === 0 ? (
              <View style={localStyles.favoriteModalState}>
                <Feather name="inbox" size={24} color={theme.textDim} />
                <Text style={localStyles.favoriteModalStateText}>Bekleyen arkadaşlık isteği yok</Text>
              </View>
            ) : (
              <ScrollView style={localStyles.favoriteModalScroll}>
                {friendRequests.map((request) => (
                  <View key={request.id} style={localStyles.friendRequestRow}>
                    <View style={localStyles.favoriteUserAvatar}>
                      <Text style={localStyles.favoriteUserAvatarText}>
                        {(request.requesterName || request.requesterUsername || '?').charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View style={localStyles.favoriteUserInfo}>
                      <Text style={localStyles.favoriteUserName}>{request.requesterName || request.requesterUsername}</Text>
                      <Text style={localStyles.favoriteUserUsername}>@{request.requesterUsername}</Text>
                    </View>
                    <View style={localStyles.friendRequestActions}>
                      <TouchableOpacity
                        style={localStyles.friendRejectButton}
                        activeOpacity={0.78}
                        onPress={() => respondToFriendRequest(request.id, 'reject')}
                      >
                        <Feather name="x" size={15} color="#fff" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={localStyles.friendAcceptButton}
                        activeOpacity={0.78}
                        onPress={() => respondToFriendRequest(request.id, 'accept')}
                      >
                        <Feather name="check" size={15} color="#07110d" />
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      <Modal
        visible={friendsListVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setFriendsListVisible(false)}
      >
        <View style={localStyles.modalBackdrop}>
          <View style={localStyles.favoriteListModal}>
            <View style={localStyles.favoriteModalHeader}>
              <Text style={localStyles.favoriteModalTitle}>Arkadaş listem</Text>
              <TouchableOpacity onPress={() => setFriendsListVisible(false)}>
                <Feather name="x" size={20} color={theme.text} />
              </TouchableOpacity>
            </View>
            {friends.length === 0 ? (
              <View style={localStyles.favoriteModalState}>
                <Feather name="users" size={24} color={theme.textDim} />
                <Text style={localStyles.favoriteModalStateText}>Henüz arkadaş yok</Text>
              </View>
            ) : (
              <ScrollView style={localStyles.favoriteModalScroll}>
                {friends.map((friend) => (
                  <View key={friend.id} style={localStyles.favoriteUserRow}>
                    <View style={localStyles.favoriteUserAvatar}>
                      <Text style={localStyles.favoriteUserAvatarText}>
                        {(friend.name || friend.username || '?').charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View style={localStyles.favoriteUserInfo}>
                      <Text style={localStyles.favoriteUserName}>{friend.name || friend.username}</Text>
                      <Text style={localStyles.favoriteUserUsername}>@{friend.username}</Text>
                    </View>
                    <Feather name="check-circle" size={18} color={theme.accent} />
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      <Modal
        visible={favoritesMenuVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setFavoritesMenuVisible(false)}
      >
        <View style={localStyles.modalBackdrop}>
          <View style={localStyles.favoriteMenu}>
            <Text style={localStyles.favoriteModalTitle}>Favoriler</Text>
            <Text style={localStyles.favoriteMenuSub}>Favori kişilerini yönet</Text>
            <TouchableOpacity
              style={[localStyles.favoriteMenuAction, localStyles.favoriteMenuActionAdd]}
              onPress={openFavoriteAdd}
            >
              <Feather name="star" size={18} color={theme.accent} />
              <Text style={localStyles.favoriteMenuText}>Favori ekle</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[localStyles.favoriteMenuAction, localStyles.favoriteMenuActionDelete]}
              onPress={openFavoriteDelete}
            >
              <Feather name="trash-2" size={18} color={theme.red} />
              <Text style={localStyles.favoriteMenuText}>Favori sil</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={localStyles.favoriteMenuCancel}
              onPress={() => setFavoritesMenuVisible(false)}
            >
              <Text style={localStyles.favoriteMenuCancelText}>Kapat</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={favoritePickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setFavoritePickerVisible(false)}
      >
        <View style={localStyles.modalBackdrop}>
          <View style={localStyles.favoriteListModal}>
            <View style={localStyles.favoriteModalHeader}>
              <Text style={localStyles.favoriteModalTitle}>Favori ekle</Text>
              <TouchableOpacity onPress={() => setFavoritePickerVisible(false)}>
                <Feather name="x" size={20} color={theme.text} />
              </TouchableOpacity>
            </View>
            {friendsLoading ? (
              <View style={localStyles.favoriteModalState}>
                <ActivityIndicator color={theme.accent} />
                <Text style={localStyles.favoriteModalStateText}>Arkadaşlar yükleniyor...</Text>
              </View>
            ) : friends.length === 0 ? (
              <View style={localStyles.favoriteModalState}>
                <Feather name="users" size={24} color={theme.textDim} />
                <Text style={localStyles.favoriteModalStateText}>Henüz arkadaş yok</Text>
              </View>
            ) : (
              <ScrollView style={localStyles.favoriteModalScroll}>
                {friends.map((friend) => {
                  const isFavorite = favorites.some((favorite) => favorite.id === friend.id);
                  return (
                    <TouchableOpacity
                      key={friend.id}
                      style={localStyles.favoriteUserRow}
                      activeOpacity={0.78}
                      disabled={isFavorite}
                      onPress={() => addFavorite(friend)}
                    >
                      <View style={localStyles.favoriteUserAvatar}>
                        <Text style={localStyles.favoriteUserAvatarText}>
                          {(friend.name || friend.username || '?').charAt(0).toUpperCase()}
                        </Text>
                      </View>
                      <View style={localStyles.favoriteUserInfo}>
                        <Text style={localStyles.favoriteUserName}>{friend.name}</Text>
                        <Text style={localStyles.favoriteUserUsername}>@{friend.username}</Text>
                      </View>
                      <View style={[localStyles.favoriteUserAddBadge, isFavorite && localStyles.favoriteUserAddedBadge]}>
                        <Feather name={isFavorite ? 'check' : 'plus'} size={15} color={isFavorite ? theme.textSub : '#07110d'} />
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      <Modal
        visible={favoriteDeleteVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setFavoriteDeleteVisible(false)}
      >
        <View style={localStyles.modalBackdrop}>
          <View style={localStyles.favoriteListModal}>
            <View style={localStyles.favoriteModalHeader}>
              <Text style={localStyles.favoriteModalTitle}>Favori sil</Text>
              <TouchableOpacity onPress={() => setFavoriteDeleteVisible(false)}>
                <Feather name="x" size={20} color={theme.text} />
              </TouchableOpacity>
            </View>
            {favorites.length === 0 ? (
              <View style={localStyles.favoriteModalState}>
                <Feather name="star" size={24} color={theme.textDim} />
                <Text style={localStyles.favoriteModalStateText}>Favori listen boş</Text>
              </View>
            ) : (
              <ScrollView style={localStyles.favoriteModalScroll}>
                {favorites.map((favorite) => (
                  <View key={favorite.id} style={localStyles.favoriteUserRow}>
                    <View style={localStyles.favoriteUserAvatar}>
                      <Text style={localStyles.favoriteUserAvatarText}>
                        {(favorite.name || favorite.username || '?').charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View style={localStyles.favoriteUserInfo}>
                      <Text style={localStyles.favoriteUserName}>{favorite.name}</Text>
                      <Text style={localStyles.favoriteUserUsername}>@{favorite.username}</Text>
                    </View>
                    <TouchableOpacity
                      style={localStyles.favoriteDeleteButton}
                      activeOpacity={0.78}
                      onPress={() => confirmRemoveFavorite(favorite)}
                    >
                      <Feather name="trash-2" size={16} color="#fff" />
                    </TouchableOpacity>
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      <Modal
        visible={frequentPickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setFrequentPickerVisible(false)}
      >
        <View style={localStyles.modalBackdrop}>
          <View style={localStyles.favoriteListModal}>
            <View style={localStyles.favoriteModalHeader}>
              <Text style={localStyles.favoriteModalTitle}>Sık kullanılan ekle</Text>
              <TouchableOpacity onPress={() => setFrequentPickerVisible(false)}>
                <Feather name="x" size={20} color={theme.text} />
              </TouchableOpacity>
            </View>
            {friendsLoading ? (
              <View style={localStyles.favoriteModalState}>
                <ActivityIndicator color={theme.accent} />
                <Text style={localStyles.favoriteModalStateText}>Arkadaşlar yükleniyor...</Text>
              </View>
            ) : friends.length === 0 ? (
              <View style={localStyles.favoriteModalState}>
                <Feather name="users" size={24} color={theme.textDim} />
                <Text style={localStyles.favoriteModalStateText}>Henüz arkadaş yok</Text>
              </View>
            ) : (
              <ScrollView style={localStyles.favoriteModalScroll}>
                {friends.map((friend) => {
                  const isFrequentUser = frequentUsers.some((frequentUser) => frequentUser.id === friend.id);
                  return (
                    <TouchableOpacity
                      key={friend.id}
                      style={localStyles.favoriteUserRow}
                      activeOpacity={0.78}
                      disabled={isFrequentUser}
                      onPress={() => addFrequentUser(friend)}
                    >
                      <View style={localStyles.favoriteUserAvatar}>
                        <Text style={localStyles.favoriteUserAvatarText}>
                          {(friend.name || friend.username || '?').charAt(0).toUpperCase()}
                        </Text>
                      </View>
                      <View style={localStyles.favoriteUserInfo}>
                        <Text style={localStyles.favoriteUserName}>{friend.name || friend.username}</Text>
                        <Text style={localStyles.favoriteUserUsername}>@{friend.username}</Text>
                      </View>
                      <View style={[localStyles.favoriteUserAddBadge, isFrequentUser && localStyles.favoriteUserAddedBadge]}>
                        <Feather name={isFrequentUser ? 'check' : 'zap'} size={15} color={isFrequentUser ? theme.textSub : '#07110d'} />
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const localStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.bg,
    position: 'relative',
  },
    header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 4,
    backgroundColor: theme.bg,
  },
  headerBtn: { padding: 8 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  friendBtn: {
    padding: 8,
    position: 'relative',
  },
  friendIconContainer: {
    position: 'relative',
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  friendPlus: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: theme.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  friendRequestBadge: {
    position: 'absolute',
    top: -8,
    right: -10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#d7263d',
    borderWidth: 2,
    borderColor: theme.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  friendRequestBadgeText: {
    color: '#fff',
    fontSize: 9,
    fontWeight: '900',
    lineHeight: 11,
  },
  profilePic: { position: 'relative' },
  profilePicInner: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.card,
    borderWidth: 2,
    borderColor: theme.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profilePicText: { color: theme.text, fontWeight: '700', fontSize: 14 },
  profileDot: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: theme.accent,
    borderWidth: 2,
    borderColor: theme.bg,
  },
  dashboardContent: {
    flex: 1,
    paddingHorizontal: 16,
    paddingBottom: 16,
    paddingTop: 4,
  },
  drawerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.56)',
    flexDirection: 'row',
  },
  drawerBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  drawerPanel: {
    width: Math.min(width * 0.84, 340),
    height: '100%',
    backgroundColor: '#111111',
    borderRightWidth: 1,
    borderRightColor: '#2a2a2a',
    paddingHorizontal: 16,
    shadowColor: '#000',
    shadowOffset: { width: 10, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 18,
    elevation: 16,
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  drawerEyebrow: {
    color: theme.accent,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.4,
  },
  drawerTitle: {
    color: theme.text,
    fontSize: 26,
    fontWeight: '900',
    marginTop: 2,
  },
  drawerClose: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerUserCard: {
    minHeight: 74,
    borderRadius: 18,
    backgroundColor: '#171717',
    borderWidth: 1,
    borderColor: '#303030',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    marginBottom: 14,
  },
  drawerAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: theme.accent + '22',
    borderWidth: 1,
    borderColor: theme.accent + '66',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  drawerAvatarText: {
    color: theme.accent,
    fontSize: 17,
    fontWeight: '900',
  },
  drawerUserInfo: {
    flex: 1,
    minWidth: 0,
  },
  drawerUserName: {
    color: theme.text,
    fontSize: 15,
    fontWeight: '900',
  },
  drawerUserMail: {
    color: theme.textSub,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 3,
  },
  drawerList: {
    flex: 1,
  },
  drawerListContent: {
    paddingBottom: 22,
    paddingTop: 2,
  },
  drawerItem: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
    paddingVertical: 7,
  },
  drawerItemIcon: {
    width: 28,
    marginRight: 14,
  },
  drawerItemText: {
    flex: 1,
    color: theme.text,
    fontSize: 15,
    fontWeight: '800',
  },
  drawerLogout: {
    marginTop: 10,
  },
  drawerLogoutText: {
    color: '#ff6b7c',
  },
  gridContainer: {
    flex: 1,
    gap: 12,
  },
  gridRow: {
    flex: 1,
    flexDirection: 'row',
    gap: 12,
  },

  // Receivables
  receivablesWrapper: {
    marginBottom: 16,
  },
  receivablesCard: {
    minHeight: 164,
    borderRadius: 16,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#06120d',
  },
  receivablesBackgroundImage: {
    borderRadius: 16,
    resizeMode: 'cover',
  },
  receivablesOverlay: {
    flex: 1,
    minHeight: 164,
    borderRadius: 16,
    backgroundColor: 'rgba(1, 8, 5, 0.22)',
  },
  receivablesContent: {
    flex: 1,
    flexDirection: 'row',
    paddingHorizontal: 14,
    paddingVertical: 12,
    position: 'relative',
    zIndex: 2,
  },
  receivablesLeft: {
    flex: 0.58,
    justifyContent: 'space-between',
    minWidth: 0,
  },
  receivablesRight: {
    flex: 0.42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  balancesColumn: {
    flexDirection: 'column',
    gap: 8,
  },
  receivablesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.8)',
    letterSpacing: 1.2,
  },
  cardLabelDark: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.textSub,
    letterSpacing: 1.2,
  },
  balanceLabel: { fontSize: 13, color: 'rgba(255,255,255,0.9)', marginBottom: 4 },
  balanceItemSecond: {},
  balanceAmount: { fontSize: 21, fontWeight: '800', letterSpacing: 0 },
  netSummary: {
    width: '100%',
    maxWidth: 132,
    minHeight: 104,
    borderRadius: 22,
    paddingHorizontal: 12,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 12,
  },
  netIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  netIconPositive: {
    backgroundColor: 'rgba(0, 193, 124, 0.95)',
  },
  netIconNegative: {
    backgroundColor: 'rgba(255, 92, 135, 0.95)',
  },
  netSummaryLabel: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 11,
    fontWeight: '900',
  },
  netSummaryValue: {
    fontSize: 20,
    fontWeight: '900',
    marginTop: 5,
  },
  netPositive: { color: theme.accent },
  netNegative: { color: theme.red },

  // Favorites management
  favoriteEmpty: {
    flex: 1,
    minHeight: 96,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  favoriteEmptyText: {
    color: theme.textSub,
    fontSize: 12,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.68)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  favoriteMenu: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 20,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.24,
    shadowRadius: 18,
    elevation: 8,
  },
  friendCenterMenu: {
    backgroundColor: '#090a09ff',
    borderColor: '#3e534cff',
  },
  friendCenterTitle: {
    color: '#ffffff',
  },
  friendCenterSub: {
    color: 'rgba(255,255,255,0.66)',
  },
  favoriteMenuSub: {
    color: theme.textSub,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 4,
    marginBottom: 6,
  },
  favoriteModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  favoriteModalTitle: {
    color: theme.text,
    fontSize: 18,
    fontWeight: '900',
  },
  favoriteMenuAction: {
    minHeight: 52,
    borderRadius: 15,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    marginTop: 10,
  },
  favoriteMenuActionAdd: {
    backgroundColor: theme.surface,
    borderColor: theme.border,
  },
  friendCenterAction: {
    backgroundColor: '#044735a5',
    borderColor: '#3e534cff',
  },
  friendCenterActionText: {
    color: '#ffffff',
  },
  favoriteMenuActionDelete: {
    backgroundColor: theme.surface,
    borderColor: theme.border,
  },
  favoriteMenuText: {
    color: theme.text,
    fontSize: 15,
    fontWeight: '800',
  },
  friendCenterIconWrap: {
    position: 'relative',
  },
  friendCenterBadge: {
    position: 'absolute',
    top: -9,
    right: -11,
    minWidth: 17,
    height: 17,
    borderRadius: 8.5,
    backgroundColor: '#d7263d',
    borderWidth: 2,
    borderColor: '#006b4f',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  friendCenterBadgeText: {
    color: '#fff',
    fontSize: 8,
    fontWeight: '900',
  },
  favoriteMenuCancel: {
    minHeight: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  favoriteMenuCancelText: {
    color: theme.textSub,
    fontSize: 14,
    fontWeight: '800',
  },
  friendCenterCancelText: {
    color: 'rgba(255,255,255,0.68)',
  },
  favoriteListModal: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '72%',
    borderRadius: 22,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 16,
  },
  favoriteModalScroll: {
    maxHeight: 420,
  },
  favoriteModalState: {
    minHeight: 130,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  favoriteModalStateText: {
    color: theme.textSub,
    fontSize: 13,
    fontWeight: '800',
  },
  favoriteUserRow: {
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
  favoriteUserAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.accent + '22',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  favoriteUserAvatarText: {
    color: theme.accent,
    fontSize: 15,
    fontWeight: '900',
  },
  favoriteUserInfo: {
    flex: 1,
    minWidth: 0,
  },
  favoriteUserName: {
    color: theme.text,
    fontSize: 14,
    fontWeight: '900',
  },
  favoriteUserUsername: {
    color: theme.textSub,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  favoriteUserAddBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: theme.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  favoriteUserAddedBadge: {
    backgroundColor: theme.border,
  },
  favoriteDeleteButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#9f1d2e',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#c73548',
  },
  friendRequestRow: {
    minHeight: 70,
    borderRadius: 17,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  friendRequestActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginLeft: 8,
  },
  friendRejectButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#8f1f2f',
    borderWidth: 1,
    borderColor: '#c73548',
    alignItems: 'center',
    justifyContent: 'center',
  },
  friendAcceptButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: theme.accent,
    borderWidth: 1,
    borderColor: '#35f8a8',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Add Expense kartı
  addExpenseCard: {
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  addExpenseBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
  },

  addExpenseCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#136b47',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#1db97a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 8,
  },

  // Frequent Users
  frequentUsersCard: {},
  loadingContainer: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  loadingText: {
    fontSize: 12,
    color: theme.textSub,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  emptyText: {
    fontSize: 12,
    color: theme.textSub,
    marginTop: 8,
  },
  frequentUserRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  userThumb: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  userThumbText: {
    fontSize: 14,
    fontWeight: '700',
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    color: theme.text,
    fontWeight: '700',
    fontSize: 12,
  },
  userStats: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  transactionCount: {
    fontSize: 10,
    color: theme.textSub,
  },
  totalAmount: {
    fontSize: 10,
    color: theme.accent,
    fontWeight: '600',
  },
  lastTransaction: {
    fontSize: 9,
    color: theme.textDim,
    marginTop: 2,
  },
  userBadge: {
    padding: 4,
    borderRadius: 8,
    backgroundColor: theme.accent + '22',
  },

  // Shared — Groups & Transactions
  halfCard: {
    flex: 1,
    backgroundColor: '#141414',
    borderRadius: 14,
    padding: 8,
    borderWidth: 1,
    borderColor: '#303030',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
    elevation: 6,
  },
  groupsCard: {},
  groupEmpty: {
    flex: 1,
    minHeight: 104,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    gap: 6,
  },
  groupEmptyTitle: {
    color: theme.text,
    fontSize: 13,
    fontWeight: '900',
    textAlign: 'center',
  },
  groupEmptySub: {
    color: theme.textSub,
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 15,
    textAlign: 'center',
  },
  transactionsCard: {},
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  groupThumb: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  groupThumbText: { fontSize: 14, fontWeight: '700' },
  groupInfo: { flex: 1 },
  groupName: { color: theme.text, fontWeight: '700', fontSize: 12 },
  groupMembers: { color: theme.textSub, fontSize: 11, marginTop: 2 },
  fundRow: { marginTop: 6 },
  fundBar: {
    height: 4,
    backgroundColor: theme.border,
    borderRadius: 2,
    overflow: 'hidden',
  },
  fundBarFill: {
    height: '100%',
    backgroundColor: theme.accent,
    borderRadius: 2,
  },
  fundText: { fontSize: 10, color: theme.textSub, marginTop: 4 },
  txRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  txName: { color: theme.text, fontSize: 11 },
  txAmount: { color: theme.text, fontSize: 11, fontWeight: '600' },
});
