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
import { formatMoney } from '../utils/money';
import { formatCategoryLabel, getCategoryVisual } from '../constants/categories';
import { apiFetch } from '../api/client';
import { getGroupIconOption as getGroupVisual } from '../constants/groupIcons';

const TRANSACTION_BLUE = theme.palette.blue;
const GroupIcon = ({ option, size = 18 }) => {
  if (option.iconSet === 'MaterialCommunityIcons') {
    return <MaterialCommunityIcons name={option.icon} size={size} color={option.color} />;
  }

  return <Feather name={option.icon} size={size} color={option.color} />;
};

const ExpenseCategoryIcon = ({ visual, size = 18 }) => (
  <Feather name={visual.icon} size={size} color={visual.color} />
);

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
      const groups = await apiFetch(`/api/Split/users/${userId}/groups`);
      const groupList = Array.isArray(groups) ? groups : [];

      const groupExpenseLists = await Promise.all(
        groupList.map(async (group) => {
          const groupExpenses = await apiFetch(`/api/Split/groups/${group.id}/expenses`).catch(() => []);
          return (Array.isArray(groupExpenses) ? groupExpenses : [])
            .filter((expense) => Number(expense.paidByUserId) === Number(userId))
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

  const renderExpense = ({ item }) => {
    const amount = Number(item.amount || 0);
    const category = formatCategoryLabel(item.category);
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
            <Text style={styles.amount}>{formatMoney(amount, item.currency)}</Text>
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
          <Text style={styles.headerTitle}>HARCAMALARIM</Text>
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
          <Text style={styles.headerTitle}>HARCAMALARIM</Text>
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
    fontSize: theme.type.xs,
    fontWeight: theme.weight.medium,
    color: theme.textSub,
    letterSpacing: 1.2,
  },
  headerSubtitle: {
    color: theme.text,
    fontSize: theme.type.lg,
    fontWeight: theme.weight.bold,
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
    fontSize: theme.type.base,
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
    fontSize: theme.type.lg,
    fontWeight: theme.weight.medium,
    color: theme.text,
    marginTop: 12,
  },
  emptySub: {
    fontSize: theme.type.sm,
    color: theme.textSub,
    marginTop: 4,
  },
  expenseCard: {
    backgroundColor: theme.modal,
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: theme.borderStrong,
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
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.borderStrong,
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
    fontSize: theme.type.lg,
    fontWeight: theme.weight.bold,
  },
  category: {
    fontSize: theme.type.sm,
    color: theme.accent,
    fontWeight: theme.weight.bold,
    marginTop: 3,
  },
  expenseDate: {
    fontSize: theme.type.xs,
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
    fontSize: theme.type.lg,
    fontWeight: theme.weight.bold,
    color: TRANSACTION_BLUE,
  },
  expenseDetails: {
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: theme.borderStrong,
  },
  description: {
    fontSize: theme.type.md,
    color: theme.text,
    fontWeight: theme.weight.medium,
  },
});
