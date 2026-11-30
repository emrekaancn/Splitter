import { useCallback, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  RefreshControl, ActivityIndicator, Alert, FlatList
} from 'react-native';
import { Feather, MaterialCommunityIcons } from '../components/PhosphorIcon';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../contexts/AuthContext';
import { theme } from '../theme.js';
import { SPLIT_API_URL } from '../api/config';

const TRANSACTION_BLUE = '#4aa3ff';
const GROUP_ICON_PREFIX = 'group-icon:';
const GROUP_ICON_OPTIONS = [
  { key: 'travel', icon: 'airplane', iconSet: 'MaterialCommunityIcons', color: '#5cc8ff' },
  { key: 'home', icon: 'home', color: '#ffb347' },
  { key: 'work', icon: 'briefcase', color: '#8f9bff' },
  { key: 'friends', icon: 'users', color: '#00c17c' },
  { key: 'couple', icon: 'heart', color: '#ff5c87' },
  { key: 'school', icon: 'book-open', color: '#c78cff' },
  { key: 'shopping', icon: 'shopping-bag', color: '#ff8f5c' },
  { key: 'event', icon: 'music', color: '#ffd166' },
  { key: 'other', icon: 'circle', color: '#b8b8b8' },
];

const GroupIcon = ({ option, size = 18 }) => {
  if (option.iconSet === 'MaterialCommunityIcons') {
    return <MaterialCommunityIcons name={option.icon} size={size} color={option.color} />;
  }

  return <Feather name={option.icon} size={size} color={option.color} />;
};

const ExpenseCategoryIcon = ({ visual, size = 18 }) => {
  if (visual.iconSet === 'MaterialCommunityIcons') {
    return <MaterialCommunityIcons name={visual.icon} size={size} color={visual.color} />;
  }

  return <Feather name={visual.icon} size={size} color={visual.color} />;
};

const getGroupVisual = (group = {}) => {
  const description = group.description || group.Description || '';
  if (description.startsWith(GROUP_ICON_PREFIX)) {
    const key = description.replace(GROUP_ICON_PREFIX, '');
    return GROUP_ICON_OPTIONS.find(option => option.key === key) || GROUP_ICON_OPTIONS[3];
  }

  const name = (group.name || group.Name || '').toLocaleLowerCase('tr-TR');
  if (/(tatil|seyahat|gezi|trip|travel|uçak|otel|italya)/.test(name)) return GROUP_ICON_OPTIONS[0];
  if (/(ev|home|kira|apartman|oda)/.test(name)) return GROUP_ICON_OPTIONS[1];
  if (/(iş|work|ofis|office|şirket|ekip)/.test(name)) return GROUP_ICON_OPTIONS[2];
  if (/(okul|school|ders|kurs)/.test(name)) return GROUP_ICON_OPTIONS.find(option => option.key === 'school');
  return GROUP_ICON_OPTIONS[3];
};

export default function TransactionsScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const userId = user?.id ?? user?.Id ?? user?.userId;
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchExpenses = useCallback(async () => {
    if (!userId) {
      Alert.alert('Hata', 'Kullanıcı girişi gerekli');
      setLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      const groupsResponse = await fetch(`${SPLIT_API_URL}/users/${userId}/groups`);
      if (!groupsResponse.ok) {
        setExpenses([]);
        return;
      }

      const groups = await groupsResponse.json();
      const groupList = Array.isArray(groups) ? groups : [];

      const groupExpenseLists = await Promise.all(
        groupList.map(async (group) => {
          const response = await fetch(`${SPLIT_API_URL}/groups/${group.id}/expenses`);
          if (!response.ok) return [];

          const groupExpenses = await response.json();
          return (Array.isArray(groupExpenses) ? groupExpenses : [])
            .filter((expense) => Number(expense.userId ?? expense.UserId) === Number(userId))
            .map((expense) => ({
              ...expense,
              groupId: group.id,
              groupName: group.name || group.Name || 'Grup',
              groupDescription: group.description || group.Description || '',
              memberCount: group.memberCount || group.MemberCount || 0,
            }));
        })
      );

      const paidExpenses = groupExpenseLists
        .flat()
        .sort((a, b) => new Date(b.date ?? b.Date) - new Date(a.date ?? a.Date));

      setExpenses(paidExpenses);
    } catch (error) {
      console.log('Expenses fetch error:', error);
      setExpenses([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userId]);

  useFocusEffect(useCallback(() => {
    fetchExpenses();
  }, [fetchExpenses]));

  const onRefresh = () => {
    setRefreshing(true);
    fetchExpenses();
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('tr-TR', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getCategoryVisual = (category = '') => {
    const normalized = category.toLocaleLowerCase('tr-TR');

    if (/(yemek|restoran|market|içecek|kahve|tatlı|atıştırmalık|yiyecek)/.test(normalized)) {
      return { icon: 'silverware-fork-knife', iconSet: 'MaterialCommunityIcons', color: '#10b981' };
    }
    if (/(ulaşım|araba|taksi|otobüs|metro|tren|uçak|yakıt|otopark)/.test(normalized)) {
      return { icon: 'navigation', color: '#22d3ee' };
    }
    if (/(ev|home|kira|fatura|tamir|mobilya|temizlik|aidat|bahçe)/.test(normalized)) {
      return { icon: 'home', color: '#f59e0b' };
    }
    if (/(eğlence|sinema|konser|bar|oyun|spor etkinliği|müze|etkinlik)/.test(normalized)) {
      return { icon: 'film', color: '#ec4899' };
    }
    if (/(sağlık|doktor|ilaç|diş|terapi|spor salonu|sigorta)/.test(normalized)) {
      return { icon: 'heart', color: '#ef4444' };
    }
    if (/(alışveriş|giyim|elektronik|hediye|kozmetik|ev eşyası|aksesuar)/.test(normalized)) {
      return { icon: 'shopping-bag', color: '#f97316' };
    }
    if (/(eğitim|kurs|kitap|okul|online eğitim|sertifika)/.test(normalized)) {
      return { icon: 'edit-3', color: '#a855f7' };
    }
    if (/(iş|ofis|toplantı|yazılım|ekipman|kargo)/.test(normalized)) {
      return { icon: 'briefcase', color: '#3b82f6' };
    }
    if (/(konaklama|otel|airbnb|hostel|kamp|resort)/.test(normalized)) {
      return { icon: 'map-pin', color: '#818cf8' };
    }
    if (/(finans|banka|banka ücreti|vergi|komisyon|borç|yatırım)/.test(normalized)) {
      return { icon: 'credit-card', color: '#14b8a6' };
    }
    if (/(kişisel|bakım|kuaför|hobi|abonelik|bağış)/.test(normalized)) {
      return { icon: 'user', color: '#eab308' };
    }
    return { icon: 'file-text', color: '#b8b8b8' };
  };

  const renderExpense = ({ item }) => {
    const amount = Number(item.amount || 0);
    const category = item.category || 'Kategori yok';
    const groupName = item.groupName || 'Grup yok';
    const categoryVisual = getCategoryVisual(category);
    const groupVisual = getGroupVisual({
      name: groupName,
      description: item.groupDescription,
    });

    return (
      <View style={styles.expenseCard}>
        <View style={styles.expenseHeader}>
          <View style={styles.flowIconWrap}>
            <View style={[
              styles.flowIconBubble,
              {
                backgroundColor: `${groupVisual.color}18`,
                borderColor: `${groupVisual.color}35`,
              }
            ]}>
              <GroupIcon option={groupVisual} size={18} />
            </View>
            <Feather name="arrow-right" size={14} color={theme.textSub} style={styles.flowArrowIcon} />
            <View style={[
              styles.flowIconBubble,
              {
                backgroundColor: `${categoryVisual.color}18`,
                borderColor: `${categoryVisual.color}35`,
              }
            ]}>
              <ExpenseCategoryIcon visual={categoryVisual} size={18} />
            </View>
          </View>
          <View style={styles.expenseInfo}>
            <Text style={styles.groupTitle} numberOfLines={1}>{groupName}</Text>
            <Text style={[styles.category, { color: categoryVisual.color }]}>{category}</Text>
            <Text style={styles.expenseDate}>{formatDate(item.date)}</Text>
          </View>
          <View style={styles.amountContainer}>
            <Text style={styles.amount}>₺{amount.toFixed(2)}</Text>
          </View>
        </View>

        <View style={styles.expenseDetails}>
          <Text style={styles.description} numberOfLines={2}>
            {item.description || 'Açıklama eklenmemiş'}
          </Text>
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
          <Text style={styles.headerTitle}>ÖDEDİĞİM FATURALAR</Text>
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.accent} />
          <Text style={styles.loadingText}>Harcamalar yükleniyor...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <View>
          <Text style={styles.headerTitle}>ÖDEDİĞİM FATURALAR</Text>
          <Text style={styles.headerSubtitle}>Gruplar adına yaptığın harcamalar</Text>
        </View>
        <TouchableOpacity style={styles.refreshBtn} onPress={onRefresh}>
          <Feather name="refresh-cw" size={20} color={theme.text} />
        </TouchableOpacity>
      </View>

      <FlatList
        data={expenses}
        keyExtractor={(item) => `${item.groupId}-${item.id}`}
        renderItem={renderExpense}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={TRANSACTION_BLUE} />
        }
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Feather name="file-text" size={48} color={theme.textDim} />
            <Text style={styles.emptyTitle}>Henüz ödediğin fatura yok</Text>
            <Text style={styles.emptySub}>Grup adına ödediğin harcamalar burada görünür</Text>
          </View>
        }
      />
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
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 4,
    backgroundColor: theme.bg,
  },
  headerTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.textSub,
    letterSpacing: 1.2,
  },
  headerSubtitle: {
    color: theme.text,
    fontSize: 16,
    fontWeight: '900',
    marginTop: 3,
  },
  refreshBtn: {
    padding: 8,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 12,
    color: theme.textSub,
    fontSize: 14,
  },
  list: {
    paddingHorizontal: 16,
    paddingTop: 0,
    paddingBottom: 24,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.text,
    marginTop: 12,
  },
  emptySub: {
    fontSize: 12,
    color: theme.textSub,
    marginTop: 4,
  },
  expenseCard: {
    backgroundColor: '#141414',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#303030',
  },
  expenseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  flowIconWrap: {
    width: 104,
    minHeight: 42,
    borderRadius: 15,
    backgroundColor: '#101010',
    borderWidth: 1,
    borderColor: '#2b2b2b',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginRight: 12,
  },
  flowIconBubble: {
    width: 34,
    height: 34,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flowArrowIcon: {
    opacity: 0.78,
  },
  expenseInfo: {
    flex: 1,
    minWidth: 0,
  },
  groupTitle: {
    color: theme.text,
    fontSize: 15,
    fontWeight: '900',
  },
  category: {
    fontSize: 12,
    color: theme.accent,
    fontWeight: '800',
    marginTop: 3,
  },
  expenseDate: {
    fontSize: 11,
    color: theme.textSub,
    marginTop: 3,
  },
  amountContainer: {
    minWidth: 90,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginLeft: 10,
    borderRadius: 13,
    backgroundColor: TRANSACTION_BLUE + '22',
    borderWidth: 1,
    borderColor: TRANSACTION_BLUE + '55',
  },
  amount: {
    fontSize: 16,
    fontWeight: '900',
    color: TRANSACTION_BLUE,
  },
  expenseDetails: {
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#2b2b2b',
  },
  description: {
    fontSize: 13,
    color: theme.text,
    fontWeight: '700',
  },
});
