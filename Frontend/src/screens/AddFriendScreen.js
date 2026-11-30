import { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  ScrollView, ActivityIndicator, Alert, KeyboardAvoidingView,
  Platform, Dimensions
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '../components/PhosphorIcon';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import { theme } from '../theme.js';
import { FRIENDS_API_URL } from '../api/config';

const { width } = Dimensions.get('window');

export default function AddFriendScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [username, setUsername] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [sendingRequests, setSendingRequests] = useState(new Set());

  const searchUsers = async () => {
    if (!username.trim()) {
      Alert.alert('Hata', 'Kullanıcı adı giriniz');
      return;
    }

    setLoading(true);
    try {
      const params = new URLSearchParams({ query: username.trim() });
      const currentUserId = user?.id ?? user?.Id ?? user?.userId;
      if (currentUserId) {
        params.append('currentUserId', String(currentUserId));
      }

      const response = await fetch(`${FRIENDS_API_URL}/search?${params.toString()}`);
      if (response.ok) {
        const data = await response.json();
        setSearchResults(data || []);
      } else {
        const data = await response.json().catch(() => null);
        Alert.alert('Hata', data?.error || 'Kullanıcı aranırken hata oluştu');
        setSearchResults([]);
      }
    } catch (error) {
      console.log('User search error:', error);
      Alert.alert('Hata', 'Kullanıcı aranırken hata oluştu');
    } finally {
      setLoading(false);
    }
  };

  const sendFriendRequest = async (targetUserId) => {
    if (!user) {
      Alert.alert('Hata', 'Kullanıcı girişi gerekli');
      return;
    }

    setSendingRequests(prev => new Set(prev).add(targetUserId));
    
    try {
      const requesterId = user?.id ?? user?.Id ?? user?.userId;
      const response = await fetch(`${FRIENDS_API_URL}/request`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requesterId,
          addresseeId: targetUserId
        })
      });

      if (response.ok) {
        // Update local state
        setSearchResults(prev => prev.map(user => 
          user.id === targetUserId 
            ? { ...user, requestSent: true }
            : user
        ));
        Alert.alert('Başarılı', 'Arkadaşlık isteği gönderildi');
      } else {
        const data = await response.json().catch(() => null);
        Alert.alert('Hata', data?.error || 'İstek gönderilirken hata oluştu');
      }
    } catch (error) {
      console.log('Friend request error:', error);
      Alert.alert('Hata', 'İstek gönderilirken hata oluştu');
    } finally {
      setSendingRequests(prev => {
        const newSet = new Set(prev);
        newSet.delete(targetUserId);
        return newSet;
      });
    }
  };

  const renderUserItem = (user) => (
    <View key={user.id} style={styles.userItem}>
      <View style={styles.userInfo}>
        <View style={styles.userAvatar}>
          <Text style={styles.userAvatarText}>
            {user.name.charAt(0).toUpperCase()}
          </Text>
        </View>
        <View style={styles.userDetails}>
          <Text style={styles.userName}>{user.name}</Text>
          <Text style={styles.userUsername}>@{user.username}</Text>
        </View>
      </View>
      
      <View style={styles.userActions}>
        {user.isFriend ? (
          <View style={styles.friendBadge}>
            <Feather name="check" size={16} color={theme.accent} />
            <Text style={styles.friendText}>Arkadaş</Text>
          </View>
        ) : user.requestSent ? (
          <View style={styles.requestSentBadge}>
            <Feather name="clock" size={16} color={theme.textSub} />
            <Text style={styles.requestSentText}>İstek Gönderildi</Text>
          </View>
        ) : (
          <TouchableOpacity
            style={[
              styles.addFriendBtn,
              sendingRequests.has(user.id) && styles.addFriendBtnDisabled
            ]}
            onPress={() => sendFriendRequest(user.id)}
            disabled={sendingRequests.has(user.id)}
          >
            {sendingRequests.has(user.id) ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Feather name="user-plus" size={16} color="#fff" />
            )}
            <Text style={styles.addFriendBtnText}>
              {sendingRequests.has(user.id) ? 'Gönderiliyor...' : 'Ekle'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <LinearGradient
        colors={['#0d3d2e', '#0f4a38', '#115a45']}
        style={[styles.header, { paddingTop: insets.top + 8 }]}
      >
        <TouchableOpacity style={styles.headerBtn} onPress={() => navigation.goBack()}>
          <Feather name="arrow-left" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>ARKADAŞ EKLE</Text>
        <View style={styles.headerPlaceholder} />
      </LinearGradient>

      <View style={styles.content}>
        <View style={styles.searchSection}>
          <View style={styles.searchContainer}>
            <Feather name="search" size={20} color={theme.textSub} style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Kullanıcı adı ara..."
              placeholderTextColor={theme.textSub}
              value={username}
              onChangeText={setUsername}
              onSubmitEditing={searchUsers}
              returnKeyType="search"
              autoCapitalize="none"
              autoCorrect={false}
            />
            <TouchableOpacity
              style={[styles.searchBtn, !username.trim() && styles.searchBtnDisabled]}
              onPress={searchUsers}
              disabled={!username.trim() || loading}
            >
              {loading ? (
                <ActivityIndicator size="small" color={theme.accent} />
              ) : (
                <Feather name="search" size={20} color={username.trim() ? theme.accent : theme.textSub} />
              )}
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.statsSection}>
          <View style={styles.statCard}>
            <Feather name="users" size={24} color={theme.accent} />
            <View style={styles.statInfo}>
              <Text style={styles.statNumber}>{searchResults.length}</Text>
              <Text style={styles.statLabel}>Bulunan Kullanıcı</Text>
            </View>
          </View>
        </View>

        <ScrollView style={styles.resultsContainer} showsVerticalScrollIndicator={false}>
          {searchResults.length === 0 && username.trim() && !loading ? (
            <View style={styles.emptyState}>
              <View style={styles.emptyIconContainer}>
                <Feather name="search" size={48} color={theme.textDim} />
              </View>
              <Text style={styles.emptyTitle}>Sonuç bulunamadı</Text>
              <Text style={styles.emptySub}>"{username}" için kullanıcı bulunamadı</Text>
              <TouchableOpacity style={styles.tryAgainBtn} onPress={() => setUsername('')}>
                <Text style={styles.tryAgainText}>Yeni arama yap</Text>
              </TouchableOpacity>
            </View>
          ) : searchResults.length === 0 && !username.trim() ? (
            <View style={styles.welcomeState}>
              <LinearGradient
                colors={['#0d3d2e', '#0f4a38', '#115a45']}
                style={styles.welcomeIcon}
              >
                <Feather name="users" size={48} color="#fff" />
              </LinearGradient>
              <Text style={[styles.welcomeTitle, { color: '#00c17c' }]}>Arkadaşlarını Bul</Text>
              <Text style={styles.welcomeSub}>Kullanıcı adı yazarak yeni arkadaşlar ekleyebilirsin</Text>
              
              <View style={styles.tipsContainer}>
                <Text style={styles.tipsTitle}>İpuçları:</Text>
                <View style={styles.tipItem}>
                  <Feather name="check-circle" size={16} color={theme.accent} />
                  <Text style={styles.tipText}>Kullanıcı adını doğru yazdığından emin ol</Text>
                </View>
                <View style={styles.tipItem}>
                  <Feather name="check-circle" size={16} color={theme.accent} />
                  <Text style={styles.tipText}>Kullanıcı adı, ad veya email ile arayabilirsin</Text>
                </View>
                <View style={styles.tipItem}>
                  <Feather name="check-circle" size={16} color={theme.accent} />
                  <Text style={styles.tipText}>Arkadaşlık isteği göndermeyi unutma</Text>
                </View>
              </View>
            </View>
          ) : (
            <View style={styles.resultsList}>
              <Text style={styles.resultsHeader}>Arama Sonuçları</Text>
              {searchResults.map(renderUserItem)}
            </View>
          )}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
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
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  headerBtn: {
    padding: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#fff',
    letterSpacing: 0.5,
  },
  headerPlaceholder: {
    width: 40,
  },
  content: {
    flex: 1,
    paddingTop: 0,
    marginTop: 0,
  },
  searchSection: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 16,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.border,
    paddingHorizontal: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  searchIcon: {
    marginRight: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: theme.text,
    paddingVertical: 14,
  },
  searchBtn: {
    padding: 8,
    marginLeft: 8,
  },
  searchBtnDisabled: {
    opacity: 0.5,
  },
  statsSection: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  statCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.card,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.border,
  },
  statInfo: {
    marginLeft: 12,
    flex: 1,
  },
  statNumber: {
    fontSize: 24,
    fontWeight: '700',
    color: theme.accent,
  },
  statLabel: {
    fontSize: 12,
    color: theme.textSub,
    marginTop: 2,
  },
  resultsContainer: {
    flex: 1,
    paddingHorizontal: 16,
  },
  resultsList: {
    paddingBottom: 20,
  },
  resultsHeader: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.textSub,
    marginBottom: 12,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: theme.card,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: theme.border,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: theme.text,
    marginTop: 12,
  },
  emptySub: {
    fontSize: 14,
    color: theme.textSub,
    marginTop: 8,
    textAlign: 'center',
    lineHeight: 20,
  },
  tryAgainBtn: {
    marginTop: 20,
    paddingHorizontal: 24,
    paddingVertical: 12,
    backgroundColor: theme.accent,
    borderRadius: 12,
  },
  tryAgainText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
  },
  welcomeState: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 20,
  },
  welcomeIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  welcomeTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: '#00ffaa',
    marginBottom: 8,
    letterSpacing: 1,
    textTransform: 'uppercase',
    textShadowColor: 'rgba(0, 255, 170, 0.3)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  welcomeSub: {
    fontSize: 16,
    color: theme.textSub,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 32,
  },
  tipsContainer: {
    width: '100%',
    backgroundColor: theme.card,
    borderRadius: 12,
    padding: 20,
    borderWidth: 1,
    borderColor: theme.border,
  },
  tipsTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.text,
    marginBottom: 16,
  },
  tipItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  tipText: {
    fontSize: 14,
    color: theme.textSub,
    marginLeft: 12,
    flex: 1,
    lineHeight: 20,
  },
  userItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.card,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: theme.border,
  },
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  userAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: theme.accent + '22',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  userAvatarText: {
    fontSize: 20,
    fontWeight: '700',
    color: theme.accent,
  },
  userDetails: {
    flex: 1,
  },
  userName: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.text,
  },
  userUsername: {
    fontSize: 14,
    color: theme.textSub,
    marginTop: 2,
  },
  userActions: {
    marginLeft: 12,
  },
  addFriendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.accent,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    gap: 8,
    shadowColor: theme.accent,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
  },
  addFriendBtnDisabled: {
    opacity: 0.6,
  },
  addFriendBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#fff',
  },
  friendBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.accent + '22',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    gap: 8,
  },
  friendText: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.accent,
  },
  requestSentBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.textSub + '22',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    gap: 8,
  },
  requestSentText: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.textSub,
  },
});
