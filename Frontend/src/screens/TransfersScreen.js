import { useCallback, useMemo, useState } from 'react';
import {
  View, Text, ScrollView, StyleSheet, Alert, TextInput,
  ActivityIndicator, TouchableOpacity, RefreshControl, Modal
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Feather } from '../components/PhosphorIcon';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { apiFetch } from '../api/client';
import { useAuth } from '../contexts/AuthContext';
import { theme } from '../theme.js';
import { DEFAULT_CURRENCY } from '../constants/currencies';
import { formatMoney, parseAmount, toAmountInput } from '../utils/money';
import { copyToClipboard } from '../utils/clipboard';
import { normalizeIban } from '../utils/iban';
import Avatar from '../components/Avatar';

const HISTORY_LIMIT = 20;

const formatDate = (value) => {
  if (!value) return '';
  const date = new Date(value);
  return date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' });
};

export default function TransfersScreen({ route, navigation }) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { groupId } = route.params;
  const userId = user?.id ?? user?.Id ?? user?.userId;

  const [ledger, setLedger] = useState(null);
  const [settlements, setSettlements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyKey, setBusyKey] = useState(null);
  const [paymentDraft, setPaymentDraft] = useState(null); // { fromUserId, toUserId, fromName, toName, toIban, amountText, note, maxAmount }
  const [copiedIban, setCopiedIban] = useState(null);

  const currencyCode = ledger?.currency || DEFAULT_CURRENCY;
  const money = (amount) => formatMoney(amount, currencyCode);
  const nameOf = (id, fallback) => (id === userId ? 'Sen' : fallback);

  const myBalance = Number(ledger?.members?.find(member => member.userId === userId)?.balance || 0);
  const transfers = ledger?.transfers || [];
  const pending = useMemo(() => settlements.filter(s => s.status === 'pending'), [settlements]);
  const history = useMemo(
    () => settlements.filter(s => s.status !== 'pending').slice(0, HISTORY_LIMIT),
    [settlements]
  );
  const toRespond = pending.filter(s => s.canRespond);
  const waitingOthers = pending.filter(s => !s.canRespond);

  const loadData = async () => {
    try {
      const [ledgerData, settlementData] = await Promise.all([
        apiFetch(`/api/Split/groups/${groupId}/balances`),
        apiFetch(`/api/Split/groups/${groupId}/settlements`),
      ]);
      setLedger(ledgerData);
      setSettlements(Array.isArray(settlementData) ? settlementData : []);
    } catch (e) {
      Alert.alert('Hata', e.message || 'Ödemeler yüklenemedi');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => {
    loadData();
  }, [groupId]));

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  // ── Ödeme kaydı (borçlu: "ödedim" → onay bekler; alacaklı: "aldım" → doğrudan onaylı)
  const openPaymentDraft = (transfer) => {
    const remaining = Math.max(Number(transfer.amount) - Number(transfer.pendingAmount || 0), 0);
    setPaymentDraft({
      fromUserId: transfer.fromUserId,
      toUserId: transfer.toUserId,
      fromName: transfer.from,
      toName: transfer.to,
      toIban: transfer.toIban,
      amountText: toAmountInput(remaining > 0 ? remaining : transfer.amount),
      note: '',
      maxAmount: Number(transfer.amount),
    });
  };

  const submitPayment = async () => {
    if (!paymentDraft) return;
    const amount = parseAmount(paymentDraft.amountText);
    if (!Number.isFinite(amount) || amount <= 0) {
      Alert.alert('Geçersiz tutar', 'Tutarı 125,50 biçiminde gir.');
      return;
    }

    const submit = async () => {
      setBusyKey('draft');
      try {
        await apiFetch(`/api/Split/groups/${groupId}/settlements`, {
          method: 'POST',
          body: {
            fromUserId: paymentDraft.fromUserId,
            toUserId: paymentDraft.toUserId,
            amount,
            note: paymentDraft.note.trim() || null,
          },
          errorMessage: 'Ödeme kaydedilemedi',
        });
        setPaymentDraft(null);
        await loadData();
      } catch (e) {
        Alert.alert('Hata', e.message || 'Ödeme kaydedilemedi');
      } finally {
        setBusyKey(null);
      }
    };

    if (amount > paymentDraft.maxAmount + 0.004) {
      Alert.alert(
        'Borçtan fazla',
        `Önerilen tutar ${money(paymentDraft.maxAmount)}. Yine de ${money(amount)} kaydedilsin mi?`,
        [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Kaydet', onPress: submit }]
      );
      return;
    }

    submit();
  };

  const respond = async (settlement, action) => {
    const key = `${action}-${settlement.id}`;
    setBusyKey(key);
    try {
      if (action === 'cancel') {
        await apiFetch(`/api/Split/groups/${groupId}/settlements/${settlement.id}`, {
          method: 'DELETE',
          errorMessage: 'Ödeme iptal edilemedi',
        });
      } else {
        await apiFetch(`/api/Split/groups/${groupId}/settlements/${settlement.id}/${action}`, {
          method: 'POST',
          errorMessage: action === 'confirm' ? 'Ödeme onaylanamadı' : 'Ödeme reddedilemedi',
        });
      }
      await loadData();
    } catch (e) {
      Alert.alert('Hata', e.message || 'İşlem tamamlanamadı');
    } finally {
      setBusyKey(null);
    }
  };

  const confirmReject = (settlement) => {
    Alert.alert(
      'Ödemeyi reddet',
      `${settlement.fromName} adlı kişinin ${money(settlement.amount)} ödemesini almadığını mı söylüyorsun?`,
      [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Reddet', style: 'destructive', onPress: () => respond(settlement, 'reject') }]
    );
  };

  const copyIban = async (iban) => {
    const copied = await copyToClipboard(normalizeIban(iban));
    if (copied) {
      setCopiedIban(iban);
      setTimeout(() => setCopiedIban(current => (current === iban ? null : current)), 2000);
    } else {
      Alert.alert('Kopyalanamadı', 'IBAN kopyalanırken bir sorun oluştu.');
    }
  };

  // ── Görünümler
  const renderIban = (iban, ownerName) => (
    <View style={styles.ibanRow}>
      <View style={styles.ibanCopy}>
        <Text style={styles.ibanLabel}>{ownerName} adlı kişinin IBAN'ı</Text>
        <Text style={styles.ibanValue} selectable>{iban}</Text>
      </View>
      <TouchableOpacity style={styles.ibanCopyButton} activeOpacity={0.75} onPress={() => copyIban(iban)}>
        <Feather name={copiedIban === iban ? 'check' : 'copy'} size={15} color={theme.accent} />
        <Text style={styles.ibanCopyText}>{copiedIban === iban ? 'Kopyalandı' : 'Kopyala'}</Text>
      </TouchableOpacity>
    </View>
  );

  const renderPerson = (name, role, avatarKey) => (
    <View style={styles.personBlock}>
      <Avatar avatarKey={avatarKey} size={44} style={styles.personAvatar} />
      <Text style={styles.personName} numberOfLines={1}>{name}</Text>
      <Text style={styles.personRole}>{role}</Text>
    </View>
  );

  const renderTransfer = (transfer) => {
    const key = `${transfer.fromUserId}-${transfer.toUserId}`;
    const iAmDebtor = transfer.fromUserId === userId;
    const iAmCreditor = transfer.toUserId === userId;
    const pendingAmount = Number(transfer.pendingAmount || 0);

    return (
      <View key={key} style={styles.card}>
        <View style={styles.transferFlow}>
          {renderPerson(nameOf(transfer.fromUserId, transfer.from), 'Ödeyecek', transfer.fromAvatarKey)}
          <View style={styles.transferMiddle}>
            <View style={styles.arrowCircle}>
              <Feather name="arrow-right" size={18} color={theme.accent} />
            </View>
            <Text style={styles.amount}>{money(transfer.amount)}</Text>
          </View>
          {renderPerson(nameOf(transfer.toUserId, transfer.to), 'Alacak', transfer.toAvatarKey)}
        </View>

        {pendingAmount > 0 && (
          <View style={styles.infoPill}>
            <Feather name="clock" size={13} color={theme.amber} />
            <Text style={styles.infoPillText}>{money(pendingAmount)} onay bekliyor</Text>
          </View>
        )}

        {iAmDebtor && (transfer.toIban
          ? renderIban(transfer.toIban, transfer.to)
          : <Text style={styles.ibanMissing}>{transfer.to} henüz IBAN eklememiş.</Text>)}

        {iAmDebtor || iAmCreditor ? (
          <TouchableOpacity
            style={styles.primaryButton}
            activeOpacity={0.8}
            onPress={() => openPaymentDraft(transfer)}
          >
            <Feather name="check-circle" size={16} color={theme.onAccent} />
            <Text style={styles.primaryButtonText}>{iAmDebtor ? 'Ödedim' : 'Ödeme aldım'}</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.mutedPill}>
            <Feather name="users" size={14} color={theme.textSub} />
            <Text style={styles.mutedPillText}>Bu ödeme diğer üyeler arasında</Text>
          </View>
        )}
      </View>
    );
  };

  const renderPendingForMe = (settlement) => (
    <View key={settlement.id} style={[styles.card, styles.pendingCard]}>
      <Text style={styles.pendingTitle}>
        {settlement.fromName} sana {money(settlement.amount)} ödediğini söylüyor
      </Text>
      {settlement.note ? <Text style={styles.pendingNote}>“{settlement.note}”</Text> : null}
      <Text style={styles.pendingMeta}>{formatDate(settlement.createdAt)}</Text>
      <View style={styles.actionRow}>
        <TouchableOpacity
          style={styles.secondaryButton}
          activeOpacity={0.8}
          disabled={busyKey !== null}
          onPress={() => confirmReject(settlement)}
        >
          {busyKey === `reject-${settlement.id}` ? (
            <ActivityIndicator size="small" color={theme.red} />
          ) : (
            <Text style={styles.rejectText}>Reddet</Text>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.primaryButton, styles.flexButton]}
          activeOpacity={0.8}
          disabled={busyKey !== null}
          onPress={() => respond(settlement, 'confirm')}
        >
          {busyKey === `confirm-${settlement.id}` ? (
            <ActivityIndicator size="small" color={theme.onAccent} />
          ) : (
            <Text style={styles.primaryButtonText}>Onayla</Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderWaiting = (settlement) => (
    <View key={settlement.id} style={styles.rowCard}>
      <View style={styles.rowIcon}>
        <Feather name="clock" size={16} color={theme.amber} />
      </View>
      <View style={styles.rowInfo}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {nameOf(settlement.fromUserId, settlement.fromName)} → {nameOf(settlement.toUserId, settlement.toName)}
        </Text>
        <Text style={styles.rowMeta}>
          {settlement.canCancel ? 'Alacaklının onayı bekleniyor' : 'Onay bekliyor'} · {formatDate(settlement.createdAt)}
        </Text>
      </View>
      <View style={styles.rowRight}>
        <Text style={styles.rowAmount}>{money(settlement.amount)}</Text>
        {settlement.canCancel && (
          <TouchableOpacity
            disabled={busyKey !== null}
            onPress={() => respond(settlement, 'cancel')}
            activeOpacity={0.7}
          >
            {busyKey === `cancel-${settlement.id}` ? (
              <ActivityIndicator size="small" color={theme.textSub} />
            ) : (
              <Text style={styles.cancelLink}>İptal et</Text>
            )}
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  const renderHistory = (settlement) => {
    const rejected = settlement.status === 'rejected';
    return (
      <View key={settlement.id} style={[styles.rowCard, rejected && styles.rowCardMuted]}>
        <View style={[styles.rowIcon, rejected && styles.rowIconRejected]}>
          <Feather name={rejected ? 'x' : 'check'} size={16} color={rejected ? theme.red : theme.accent} />
        </View>
        <View style={styles.rowInfo}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {nameOf(settlement.fromUserId, settlement.fromName)} → {nameOf(settlement.toUserId, settlement.toName)}
          </Text>
          <Text style={styles.rowMeta}>
            {rejected ? 'Reddedildi' : 'Onaylandı'} · {formatDate(settlement.confirmedAt || settlement.rejectedAt || settlement.createdAt)}
          </Text>
        </View>
        <Text style={[styles.rowAmount, rejected && styles.rowAmountMuted]}>{money(settlement.amount)}</Text>
      </View>
    );
  };

  const balanceLabel = Math.abs(myBalance) < 0.005
    ? 'Bu grupta hesabın kapalı'
    : myBalance > 0 ? 'Bu gruptan alacağın' : 'Bu gruba borcun';

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity style={styles.headerButton} onPress={() => navigation.goBack()}>
          <Feather name="chevron-left" size={24} color={theme.text} />
        </TouchableOpacity>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>HESAPLAŞMA</Text>
          <Text style={styles.headerTitle}>Ödemeler</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} />}
      >
        <LinearGradient
          colors={theme.gradients.hero}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.summaryCard}
        >
          <Text style={styles.summaryLabel}>{balanceLabel}</Text>
          <Text style={styles.summaryAmount}>{money(Math.abs(myBalance))}</Text>
          <View style={styles.summaryFooter}>
            <View style={styles.summaryPill}>
              <Feather name="repeat" size={13} color={theme.text} />
              <Text style={styles.summaryPillText}>{transfers.length} açık ödeme</Text>
            </View>
            {pending.length > 0 && (
              <View style={styles.summaryPill}>
                <Feather name="clock" size={13} color={theme.text} />
                <Text style={styles.summaryPillText}>{pending.length} onay bekliyor</Text>
              </View>
            )}
          </View>
        </LinearGradient>

        {loading ? (
          <View style={styles.loadingState}>
            <ActivityIndicator size="large" color={theme.accent} />
            <Text style={styles.loadingText}>Ödemeler hesaplanıyor...</Text>
          </View>
        ) : (
          <>
            {toRespond.length > 0 && (
              <>
                <Text style={styles.sectionTitle}>Onayını bekleyenler</Text>
                {toRespond.map(renderPendingForMe)}
              </>
            )}

            <Text style={styles.sectionTitle}>Önerilen ödemeler</Text>
            {transfers.length === 0 ? (
              <View style={styles.emptyCard}>
                <View style={styles.emptyIcon}>
                  <Feather name="check-circle" size={30} color={theme.accent} />
                </View>
                <Text style={styles.emptyTitle}>Herkes ödeşti</Text>
                <Text style={styles.emptySub}>Bu grupta yapılacak ödeme yok.</Text>
              </View>
            ) : (
              transfers.map(renderTransfer)
            )}

            {waitingOthers.length > 0 && (
              <>
                <Text style={styles.sectionTitle}>Onay bekleyen ödemeler</Text>
                {waitingOthers.map(renderWaiting)}
              </>
            )}

            {history.length > 0 && (
              <>
                <Text style={styles.sectionTitle}>Geçmiş</Text>
                {history.map(renderHistory)}
              </>
            )}
          </>
        )}
      </ScrollView>

      <Modal
        visible={paymentDraft !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPaymentDraft(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.confirmIcon}>
              <Feather name="credit-card" size={22} color={theme.accent} />
            </View>
            <Text style={styles.modalTitle}>
              {paymentDraft?.fromUserId === userId ? 'Ödeme yaptım' : 'Ödeme aldım'}
            </Text>
            <Text style={styles.modalText}>
              {paymentDraft?.fromUserId === userId
                ? `${paymentDraft?.toName} onayladığında borcundan düşülecek. Kısmi ödeme yapabilirsin.`
                : `${paymentDraft?.fromName} adlı kişiden aldığın tutar hemen bakiyeye yansır.`}
            </Text>

            {paymentDraft?.fromUserId === userId && paymentDraft?.toIban
              ? renderIban(paymentDraft.toIban, paymentDraft.toName)
              : null}

            <Text style={styles.inputLabel}>Tutar</Text>
            <View style={styles.amountInputWrap}>
              <TextInput
                style={styles.amountInput}
                keyboardType="decimal-pad"
                value={paymentDraft?.amountText ?? ''}
                onChangeText={(text) => setPaymentDraft(draft => ({ ...draft, amountText: text }))}
                placeholder="0,00"
                placeholderTextColor={theme.textDim}
              />
              <Text style={styles.amountSuffix}>{currencyCode}</Text>
            </View>

            <Text style={styles.inputLabel}>Not (isteğe bağlı)</Text>
            <TextInput
              style={styles.noteInput}
              value={paymentDraft?.note ?? ''}
              onChangeText={(text) => setPaymentDraft(draft => ({ ...draft, note: text }))}
              placeholder="Ör. havale ile gönderildi"
              placeholderTextColor={theme.textDim}
              maxLength={200}
            />

            <View style={styles.actionRow}>
              <TouchableOpacity
                style={styles.secondaryButton}
                activeOpacity={0.8}
                onPress={() => setPaymentDraft(null)}
                disabled={busyKey === 'draft'}
              >
                <Text style={styles.secondaryButtonText}>Vazgeç</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryButton, styles.flexButton]}
                activeOpacity={0.8}
                onPress={submitPayment}
                disabled={busyKey === 'draft'}
              >
                {busyKey === 'draft' ? (
                  <ActivityIndicator size="small" color={theme.onAccent} />
                ) : (
                  <Text style={styles.primaryButtonText}>Kaydet</Text>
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
  headerCopy: {
    flex: 1,
  },
  eyebrow: {
    color: theme.accent,
    fontSize: theme.type.xs,
    fontWeight: theme.weight.bold,
    letterSpacing: 1.3,
  },
  headerTitle: {
    color: theme.text,
    fontSize: theme.type.h2,
    fontWeight: theme.weight.bold,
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
    borderColor: theme.glassLight,
    marginBottom: 8,
  },
  summaryLabel: {
    color: theme.textOnDarkDim,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.bold,
    letterSpacing: 0.6,
  },
  summaryAmount: {
    color: theme.text,
    fontSize: theme.type.display,
    fontWeight: theme.weight.bold,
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
    backgroundColor: theme.glassLight,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
  },
  summaryPillText: {
    color: theme.text,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.bold,
  },
  sectionTitle: {
    color: theme.text,
    fontSize: theme.type.lg,
    fontWeight: theme.weight.bold,
    marginTop: 20,
    marginBottom: 10,
  },
  card: {
    backgroundColor: theme.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 16,
    marginBottom: 12,
  },
  pendingCard: {
    borderColor: theme.amber + '66',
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
  personAvatar: {
    marginBottom: 8,
  },
  ibanRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
    padding: 12,
    borderRadius: 14,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
  },
  ibanCopy: {
    flex: 1,
    minWidth: 0,
  },
  ibanLabel: {
    color: theme.textSub,
    fontSize: theme.type.xs,
    fontWeight: theme.weight.medium,
  },
  ibanValue: {
    color: theme.text,
    fontSize: theme.type.md,
    fontWeight: theme.weight.bold,
    marginTop: 3,
  },
  ibanCopyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: theme.accentGlow,
  },
  ibanCopyText: {
    color: theme.accent,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.bold,
  },
  ibanMissing: {
    color: theme.textSub,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.medium,
    textAlign: 'center',
    marginTop: 12,
  },
  personName: {
    color: theme.text,
    fontSize: theme.type.md,
    fontWeight: theme.weight.bold,
    textAlign: 'center',
  },
  personRole: {
    color: theme.textSub,
    fontSize: theme.type.xs,
    fontWeight: theme.weight.medium,
    marginTop: 3,
  },
  transferMiddle: {
    width: 118,
    alignItems: 'center',
    paddingHorizontal: 8,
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
    fontSize: theme.type.lg,
    fontWeight: theme.weight.bold,
    textAlign: 'center',
  },
  infoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: theme.amber + '18',
  },
  infoPillText: {
    color: theme.amber,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.bold,
  },
  primaryButton: {
    minHeight: 44,
    borderRadius: 16,
    backgroundColor: theme.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 14,
    paddingHorizontal: 16,
  },
  primaryButtonText: {
    color: theme.onAccent,
    fontSize: theme.type.base,
    fontWeight: theme.weight.bold,
  },
  flexButton: {
    flex: 1,
  },
  secondaryButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: 16,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
  },
  secondaryButtonText: {
    color: theme.text,
    fontSize: theme.type.base,
    fontWeight: theme.weight.bold,
  },
  rejectText: {
    color: theme.red,
    fontSize: theme.type.base,
    fontWeight: theme.weight.bold,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  mutedPill: {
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
  mutedPillText: {
    color: theme.textSub,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.bold,
  },
  pendingTitle: {
    color: theme.text,
    fontSize: theme.type.lg,
    fontWeight: theme.weight.bold,
    lineHeight: 21,
  },
  pendingNote: {
    color: theme.textSub,
    fontSize: theme.type.md,
    fontStyle: 'italic',
    marginTop: 6,
  },
  pendingMeta: {
    color: theme.textSub,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.medium,
    marginTop: 6,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 12,
    marginBottom: 8,
  },
  rowCardMuted: {
    opacity: 0.7,
  },
  rowIcon: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: theme.accentGlow,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  rowIconRejected: {
    backgroundColor: theme.redGlow,
  },
  rowInfo: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    color: theme.text,
    fontSize: theme.type.base,
    fontWeight: theme.weight.bold,
  },
  rowMeta: {
    color: theme.textSub,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.medium,
    marginTop: 3,
  },
  rowRight: {
    alignItems: 'flex-end',
    marginLeft: 8,
  },
  rowAmount: {
    color: theme.text,
    fontSize: theme.type.base,
    fontWeight: theme.weight.bold,
    marginLeft: 8,
  },
  rowAmountMuted: {
    color: theme.textSub,
    textDecorationLine: 'line-through',
  },
  cancelLink: {
    color: theme.red,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.bold,
    marginTop: 4,
  },
  loadingState: {
    alignItems: 'center',
    paddingVertical: 48,
  },
  loadingText: {
    color: theme.textSub,
    fontSize: theme.type.md,
    fontWeight: theme.weight.medium,
    marginTop: 12,
  },
  emptyCard: {
    minHeight: 180,
    backgroundColor: theme.card,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  emptyIcon: {
    width: 62,
    height: 62,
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
    fontSize: theme.type.xl,
    fontWeight: theme.weight.bold,
  },
  emptySub: {
    color: theme.textSub,
    fontSize: theme.type.md,
    fontWeight: theme.weight.medium,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 6,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: theme.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 24,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 20,
    alignItems: 'center',
  },
  confirmIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: theme.accent + '18',
    borderWidth: 1,
    borderColor: theme.accent + '44',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    color: theme.text,
    fontSize: theme.type.xl,
    fontWeight: theme.weight.bold,
  },
  modalText: {
    color: theme.textSub,
    fontSize: theme.type.md,
    fontWeight: theme.weight.medium,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 6,
  },
  inputLabel: {
    alignSelf: 'flex-start',
    color: theme.textSub,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.bold,
    marginTop: 12,
    marginBottom: 6,
  },
  amountInputWrap: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.border,
    paddingHorizontal: 14,
  },
  amountInput: {
    flex: 1,
    color: theme.text,
    fontSize: theme.type.xxl,
    fontWeight: theme.weight.bold,
    paddingVertical: 12,
  },
  amountSuffix: {
    color: theme.accent,
    fontSize: theme.type.base,
    fontWeight: theme.weight.bold,
  },
  noteInput: {
    width: '100%',
    color: theme.text,
    fontSize: theme.type.base,
    fontWeight: theme.weight.medium,
    backgroundColor: theme.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
});
