import { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  RefreshControl, ActivityIndicator, Alert
} from 'react-native';
import { Feather } from '../components/PhosphorIcon';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import { theme } from '../theme.js';
import { TRANSFERS_API_URL } from '../api/config';

export default function TransferScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [transfers, setTransfers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    fetchTransfers();
  }, []);

  const fetchTransfers = async () => {
    if (!user) {
      Alert.alert('Hata', 'Kullanıcı girişi gerekli');
      return;
    }

    try {
      const response = await fetch(`${TRANSFERS_API_URL}/user/${user.id}`);
      if (response.ok) {
        const data = await response.json();
        setTransfers(data || []);
      } else {
        console.log('Transfer fetch error');
        // Mock data for testing
        setTransfers([
          {
            id: 1,
            fromUser: 'Ahmet Yılmaz',
            toUser: 'Sen',
            amount: 250.00,
            purpose: 'Restoran hesabı',
            groupName: 'Arkadaşlar',
            date: '2024-04-30T18:30:00',
            type: 'incoming'
          },
          {
            id: 2,
            fromUser: 'Sen',
            toUser: 'Mehmet Kaya',
            amount: 150.00,
            purpose: 'Sinema biletleri',
            groupName: 'Film Grubu',
            date: '2024-04-29T20:15:00',
            type: 'outgoing'
          },
          {
            id: 3,
            fromUser: 'Ayşe Demir',
            toUser: 'Sen',
            amount: 75.50,
            purpose: 'Kahve ikramı',
            groupName: 'İş Arkadaşları',
            date: '2024-04-29T14:20:00',
            type: 'incoming'
          },
          {
            id: 4,
            fromUser: 'Sen',
            toUser: 'Fatma Çelik',
            amount: 320.00,
            purpose: 'Market alışverişi',
            groupName: 'Ev Arkadaşları',
            date: '2024-04-28T16:45:00',
            type: 'outgoing'
          }
        ]);
      }
    } catch (error) {
      console.log('Transfer fetch error:', error);
      // Mock data for testing
      setTransfers([
        {
          id: 1,
          fromUser: 'Ahmet Yılmaz',
          toUser: 'Sen',
          amount: 250.00,
          purpose: 'Restoran hesabı',
          groupName: 'Arkadaşlar',
          date: '2024-04-30T18:30:00',
          type: 'incoming'
        }
      ]);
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
          <Text style={styles.headerTitle}>TRANSFERLER</Text>
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.accent} />
          <Text style={styles.loadingText}>Transferler yükleniyor...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Text style={styles.headerTitle}>TRANSFERLER</Text>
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
            <Text style={styles.emptyTitle}>Henüz transfer yok</Text>
            <Text style={styles.emptySub}>Grup harcamalarını ödemeye başla</Text>
          </View>
        ) : (
          transfers.map((transfer) => (
            <View key={transfer.id} style={styles.transferCard}>
              <View style={styles.transferHeader}>
                <View style={styles.transferInfo}>
                  <Text style={styles.transferGroup}>{transfer.groupName}</Text>
                  <Text style={styles.transferDate}>{formatDate(transfer.date)}</Text>
                </View>
                <View style={[
                  styles.amountContainer,
                  transfer.type === 'incoming' ? styles.incomingAmount : styles.outgoingAmount
                ]}>
                  <Text style={[
                    styles.amount,
                    transfer.type === 'incoming' ? styles.incomingText : styles.outgoingText
                  ]}>
                    {transfer.type === 'incoming' ? '+' : '-'}₺{transfer.amount.toFixed(2)}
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
    fontSize: 11,
    fontWeight: '700',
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
    fontSize: 14,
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
    fontSize: 14,
    fontWeight: '700',
    color: theme.text,
    marginBottom: 2,
  },
  transferDate: {
    fontSize: 11,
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
    fontSize: 14,
    fontWeight: '700',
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
    fontSize: 13,
    color: theme.text,
    marginLeft: 8,
    fontWeight: '600',
  },
  purpose: {
    fontSize: 12,
    color: theme.textSub,
    marginLeft: 24,
  },
});
