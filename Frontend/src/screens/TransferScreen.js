import { useCallback, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  RefreshControl, ActivityIndicator, Alert
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Feather } from '../components/PhosphorIcon';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import { theme } from '../theme.js';
import { formatMoney } from '../utils/money';
import { apiFetch } from '../api/client';

export default function TransferScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [transfers, setTransfers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Ödeme kaydedip/onaylayıp sekmeye dönünce liste güncel olsun.
  useFocusEffect(useCallback(() => {
    fetchTransfers();
  }, [user?.id]));

  const fetchTransfers = async () => {
    if (!user) {
      Alert.alert('Hata', 'Kullanıcı girişi gerekli');
      return;
    }

    try {
      const data = await apiFetch(`/api/transfers/user/${user.id}`, {
        errorMessage: 'Ödemeler yüklenemedi',
      });
      setTransfers(Array.isArray(data) ? data : []);
    } catch (error) {
            setTransfers([]);
      Alert.alert('Hata', error.message || 'Ödemeler yüklenemedi');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchTransfers();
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

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
          <Text style={styles.headerTitle}>ÖDEMELER</Text>
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.accent} />
          <Text style={styles.loadingText}>Ödemeler yükleniyor...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Text style={styles.headerTitle}>ÖDEMELER</Text>
        <TouchableOpacity style={styles.refreshBtn} onPress={onRefresh}>
          <Feather name="refresh-cw" size={20} color={theme.text} />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        showsVerticalScrollIndicator={false}
      >
        {transfers.length === 0 ? (
          <View style={styles.emptyState}>
            <Feather name="repeat" size={48} color={theme.textDim} />
            <Text style={styles.emptyTitle}>Henüz ödeme yok</Text>
            <Text style={styles.emptySub}>Bir gruptaki borcunu ödediğinde burada görünür</Text>
          </View>
        ) : (
          transfers.map((transfer) => (
            <View key={transfer.id} style={styles.transferCard}>
              <View style={styles.transferHeader}>
                <View style={styles.transferInfo}>
                  <Text style={styles.transferGroup}>{transfer.groupName}</Text>
                  <Text style={styles.transferDate}>
                    {formatDate(transfer.date)}{transfer.status === 'pending' ? ' · Onay bekliyor' : ''}
                  </Text>
                </View>
                <View style={[
                  styles.amountContainer,
                  transfer.type === 'incoming' ? styles.incomingAmount : styles.outgoingAmount
                ]}>
                  <Text style={[
                    styles.amount,
                    transfer.type === 'incoming' ? styles.incomingText : styles.outgoingText
                  ]}>
                    {transfer.type === 'incoming' ? '+' : '-'}{formatMoney(transfer.amount, transfer.currency)}
                  </Text>
                </View>
              </View>
              
              <View style={styles.transferDetails}>
                <View style={styles.transferRow}>
                  <Feather 
                    name={transfer.type === 'incoming' ? 'arrow-down' : 'arrow-up'} 
                    size={16} 
                    color={transfer.type === 'incoming' ? theme.accent : theme.red} 
                  />
                  <Text style={styles.transferText}>
                    {transfer.type === 'incoming' ? transfer.fromUser : transfer.toUser}
                  </Text>
                </View>
                <Text style={styles.purpose}>{transfer.purpose}</Text>
              </View>
            </View>
          ))
        )}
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
  scroll: {
    flex: 1,
  },
  scrollContent: {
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
  transferCard: {
    backgroundColor: theme.card,
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: theme.border,
  },
  transferHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  transferInfo: {
    flex: 1,
  },
  transferGroup: {
    fontSize: theme.type.base,
    fontWeight: theme.weight.medium,
    color: theme.text,
    marginBottom: 2,
  },
  transferDate: {
    fontSize: theme.type.xs,
    color: theme.textSub,
  },
  amountContainer: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  incomingAmount: {
    backgroundColor: theme.accent + '22',
  },
  outgoingAmount: {
    backgroundColor: theme.red + '22',
  },
  amount: {
    fontSize: theme.type.base,
    fontWeight: theme.weight.medium,
  },
  incomingText: {
    color: theme.accent,
  },
  outgoingText: {
    color: theme.red,
  },
  transferDetails: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: theme.border,
  },
  transferRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  transferText: {
    fontSize: theme.type.md,
    color: theme.text,
    marginLeft: 8,
    fontWeight: theme.weight.medium,
  },
  purpose: {
    fontSize: theme.type.sm,
    color: theme.textSub,
    marginLeft: 24,
  },
});
