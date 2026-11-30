import { useEffect, useMemo, useState } from 'react';
import {
  View, Text, FlatList, StyleSheet, Alert,
  ActivityIndicator, TouchableOpacity, RefreshControl, Modal
} from 'react-native';
import { Feather } from '../components/PhosphorIcon';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SPLIT_API_URL } from '../api/config';
import { useAuth } from '../contexts/AuthContext';
import { theme } from '../theme.js';

const API = SPLIT_API_URL;

export default function TransfersScreen({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { groupId } = route.params;
  const [transfers, setTransfers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [paymentToConfirm, setPaymentToConfirm] = useState(null);
  const [payingTransferKey, setPayingTransferKey] = useState(null);
  const userId = user?.id ?? user?.Id ?? user?.userId;

  useEffect(() => {
    fetchTransfers();
  }, []);

  const totalTransferAmount = useMemo(() => {
    return transfers.reduce((sum, transfer) => sum + Number(transfer.amount || 0), 0);
  }, [transfers]);

  const fetchTransfers = async () => {
    try {
      const res = await fetch(`${API}/groups/${groupId}/transfers`);
      const data = await res.json();
      setTransfers(Array.isArray(data) ? data : []);
    } catch (e) {
      Alert.alert('Hata', 'Ödemeler yüklenemedi');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchTransfers();
  };

  const getTransferKey = (transfer) => (
    `${transfer.fromUserId ?? transfer.FromUserId}-${transfer.toUserId ?? transfer.ToUserId}-${Number((transfer.amount ?? transfer.Amount) || 0).toFixed(2)}`
  );

  const openPaymentConfirm = (transfer) => {
    setPaymentToConfirm(transfer);
  };

  const confirmPaymentDone = async () => {
    if (!paymentToConfirm) return;

    const fromUserId = paymentToConfirm.fromUserId ?? paymentToConfirm.FromUserId;
    const toUserId = paymentToConfirm.toUserId ?? paymentToConfirm.ToUserId;
    const amount = Number((paymentToConfirm.amount ?? paymentToConfirm.Amount) || 0);
    const transferKey = getTransferKey(paymentToConfirm);

    setPayingTransferKey(transferKey);
    try {
      const response = await fetch(`${API}/groups/${groupId}/transfers/mark-paid`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fromUserId, toUserId, amount }),
      });

      if (!response.ok) {
        const message = await readResponseMessage(response, 'Ödeme kapatılamadı');
        Alert.alert('Hata', message);
        return;
      }

      setPaymentToConfirm(null);
      setTransfers(current => current.filter(transfer => getTransferKey(transfer) !== transferKey));
      fetchTransfers();
    } catch (e) {
      console.log('Confirm payment error:', e);
      Alert.alert('Hata', 'Ödeme kapatılamadı');
    } finally {
      setPayingTransferKey(null);
    }
  };

  const renderTransfer = ({ item }) => {
    const amount = Number((item.amount ?? item.Amount) || 0);
    const fromUserId = item.fromUserId ?? item.FromUserId;
    const fromName = item.from ?? item.From ?? '';
    const toName = item.to ?? item.To ?? '';
    const transferKey = getTransferKey(item);
    const canConfirmPayment = userId === fromUserId;

    return (
      <View style={styles.transferCard}>
        <View style={styles.transferFlow}>
          <View style={styles.personBlock}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{fromName?.[0]?.toUpperCase() || '?'}</Text>
            </View>
            <Text style={styles.personName} numberOfLines={1}>{fromName}</Text>
            <Text style={styles.personRole}>Ödeyecek</Text>
          </View>

          <View style={styles.transferMiddle}>
            <View style={styles.arrowCircle}>
              <Feather name="arrow-right" size={18} color={theme.accent} />
            </View>
            <Text style={styles.amount}>{amount.toFixed(2)} ₺</Text>
          </View>

          <View style={styles.personBlock}>
            <View style={[styles.avatar, styles.receiverAvatar]}>
              <Text style={[styles.avatarText, styles.receiverAvatarText]}>{toName?.[0]?.toUpperCase() || '?'}</Text>
            </View>
            <Text style={styles.personName} numberOfLines={1}>{toName}</Text>
            <Text style={styles.personRole}>Alacak</Text>
          </View>
        </View>

        {canConfirmPayment ? (
          <TouchableOpacity
            style={styles.paymentDoneButton}
            activeOpacity={0.78}
            onPress={() => openPaymentConfirm(item)}
            disabled={payingTransferKey === transferKey}
          >
            {payingTransferKey === transferKey ? (
              <ActivityIndicator size="small" color="#07110d" />
            ) : (
              <>
                <Feather name="check-circle" size={16} color="#07110d" />
                <Text style={styles.paymentDoneText}>Ödeme yapıldı</Text>
              </>
            )}
          </TouchableOpacity>
        ) : (
          <View style={styles.paymentWaitingPill}>
            <Feather name="clock" size={14} color={theme.textSub} />
            <Text style={styles.paymentWaitingText}>Borçlunun onayı bekleniyor</Text>
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity style={styles.headerButton} onPress={() => navigation.goBack()}>
          <Feather name="chevron-left" size={24} color={theme.text} />
        </TouchableOpacity>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>SETTLEMENTS</Text>
          <Text style={styles.headerTitle}>Ödemeler</Text>
        </View>
      </View>

      <FlatList
        data={transfers}
        keyExtractor={(item) => getTransferKey(item)}
        renderItem={renderTransfer}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <LinearGradient
            colors={['#063826', '#0b4c36', '#00a86b']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.summaryCard}
          >
            <Text style={styles.summaryLabel}>Dengeleme Özeti</Text>
            <Text style={styles.summaryAmount}>{totalTransferAmount.toFixed(2)} ₺</Text>
            <View style={styles.summaryFooter}>
              <View style={styles.summaryPill}>
                <Feather name="repeat" size={13} color="#fff" />
                <Text style={styles.summaryPillText}>{transfers.length} ödeme</Text>
              </View>
            </View>
          </LinearGradient>
        }
        ListEmptyComponent={
          loading ? (
            <View style={styles.loadingState}>
              <ActivityIndicator size="large" color={theme.accent} />
              <Text style={styles.loadingText}>Ödemeler hesaplanıyor...</Text>
            </View>
          ) : (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIcon}>
                <Feather name="check-circle" size={34} color={theme.accent} />
              </View>
              <Text style={styles.emptyTitle}>Herkes eşit</Text>
              <Text style={styles.emptySub}>Bu grup için yapılacak ödeme görünmüyor.</Text>
            </View>
          )
        }
      />

      <Modal
        visible={paymentToConfirm !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPaymentToConfirm(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.confirmModal}>
            <View style={styles.confirmIcon}>
              <Feather name="check-circle" size={24} color={theme.accent} />
            </View>
            <Text style={styles.confirmTitle}>Ödeme yapıldı mı?</Text>
            <Text style={styles.confirmText}>
              Bu borcu kapatırsan ödeme listeden düşecek.
            </Text>
            <View style={styles.confirmActions}>
              <TouchableOpacity
                style={styles.cancelButton}
                activeOpacity={0.78}
                onPress={() => setPaymentToConfirm(null)}
                disabled={payingTransferKey !== null}
              >
                <Text style={styles.cancelText}>İptal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.acceptButton}
                activeOpacity={0.78}
                onPress={confirmPaymentDone}
                disabled={payingTransferKey !== null}
              >
                {payingTransferKey !== null ? (
                  <ActivityIndicator size="small" color="#07110d" />
                ) : (
                  <Text style={styles.acceptText}>Evet, yapıldı</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

async function readResponseMessage(response, fallback) {
  const contentType = response.headers.get('content-type') ?? '';

  if (contentType.includes('application/json')) {
    const data = await response.json();
    return data.error || data.message || fallback;
  }

  const text = await response.text();
  return text || fallback;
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
  headerCopy: {
    flex: 1,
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
    marginBottom: 18,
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
  transferCard: {
    backgroundColor: theme.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 16,
    marginBottom: 12,
  },
  transferFlow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  personBlock: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 16,
    backgroundColor: theme.redGlow,
    borderWidth: 1,
    borderColor: theme.red + '55',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  receiverAvatar: {
    backgroundColor: theme.accent + '18',
    borderColor: theme.accent + '55',
  },
  avatarText: {
    color: theme.red,
    fontSize: 18,
    fontWeight: '900',
  },
  receiverAvatarText: {
    color: theme.accent,
  },
  personName: {
    color: theme.text,
    fontSize: 13,
    fontWeight: '900',
    textAlign: 'center',
  },
  personRole: {
    color: theme.textSub,
    fontSize: 11,
    fontWeight: '700',
    marginTop: 3,
  },
  transferMiddle: {
    width: 108,
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  arrowCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: theme.accent + '18',
    borderWidth: 1,
    borderColor: theme.accent + '33',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  amount: {
    color: theme.accent,
    fontSize: 16,
    fontWeight: '900',
    textAlign: 'center',
  },
  paymentDoneButton: {
    minHeight: 44,
    borderRadius: 16,
    backgroundColor: theme.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 14,
  },
  paymentDoneText: {
    color: '#07110d',
    fontSize: 13,
    fontWeight: '900',
  },
  paymentWaitingPill: {
    minHeight: 38,
    borderRadius: 15,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    marginTop: 14,
    paddingHorizontal: 12,
  },
  paymentWaitingText: {
    color: theme.textSub,
    fontSize: 12,
    fontWeight: '800',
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
    minHeight: 220,
    backgroundColor: theme.card,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  emptyIcon: {
    width: 70,
    height: 70,
    borderRadius: 24,
    backgroundColor: theme.accent + '18',
    borderWidth: 1,
    borderColor: theme.accent + '33',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    color: theme.text,
    fontSize: 20,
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
  confirmModal: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 24,
    backgroundColor: '#141414',
    borderWidth: 1,
    borderColor: '#343434',
    padding: 20,
    alignItems: 'center',
  },
  confirmIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: theme.accent + '18',
    borderWidth: 1,
    borderColor: theme.accent + '44',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  confirmTitle: {
    color: theme.text,
    fontSize: 19,
    fontWeight: '900',
  },
  confirmText: {
    color: theme.textSub,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 8,
  },
  confirmActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
    width: '100%',
  },
  cancelButton: {
    flex: 1,
    minHeight: 46,
    borderRadius: 16,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    color: theme.text,
    fontSize: 14,
    fontWeight: '900',
  },
  acceptButton: {
    flex: 1,
    minHeight: 46,
    borderRadius: 16,
    backgroundColor: theme.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptText: {
    color: '#07110d',
    fontSize: 14,
    fontWeight: '900',
  },
});
