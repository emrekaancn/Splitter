import { useCallback, useState } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity,
  RefreshControl, ActivityIndicator, Alert
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '../components/PhosphorIcon';
import Avatar from '../components/Avatar';
import { apiFetch } from '../api/client';
import { theme } from '../theme.js';
import { formatMoney } from '../utils/money';
import { copyToClipboard } from '../utils/clipboard';
import { normalizeIban } from '../utils/iban';

/**
 * "Kime ne borçluyum / kim bana borçlu" özeti — tüm gruplar, tek istek (GET api/me/balances).
 */
export default function BalancesScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [copiedIban, setCopiedIban] = useState(null);

  const loadSummary = async () => {
    try {
      setSummary(await apiFetch('/api/me/balances'));
    } catch (e) {
      Alert.alert('Hata', e.message || 'Bakiyeler yüklenemedi');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => {
    loadSummary();
  }, []));

  const people = summary?.people || [];
  const debts = people.filter(person => person.amount < 0);
  const credits = people.filter(person => person.amount > 0);
  // Net sıfır ama gruplarda karşılıklı borç: ödeme grup bazında yapıldığı için ayrıca listelenir.
  const mutual = people.filter(person => person.amount === 0);
  const totals = summary?.totals || [];
  const groups = summary?.groups || [];

  const openGroupPayments = (groupId) => navigation.navigate('Transfers', { groupId });

  const copyIban = async (iban) => {
    if (await copyToClipboard(normalizeIban(iban))) {
      setCopiedIban(iban);
      setTimeout(() => setCopiedIban(current => (current === iban ? null : current)), 2000);
    } else {
      Alert.alert('Kopyalanamadı', 'IBAN kopyalanırken bir sorun oluştu.');
    }
  };

  const renderPerson = (person) => {
    const iOwe = person.amount < 0;
    const isMutual = person.amount === 0;
    const personSub = isMutual
      ? 'Net sıfır, ama her grupta ayrı ödenmeli'
      : iOwe ? 'Ona ödeyeceksin' : 'Sana ödeyecek';
    return (
      <View key={`${person.userId}-${person.currency}`} style={styles.personCard}>
        <View style={styles.personHeader}>
          <Avatar avatarKey={person.avatarKey} size={42} />
          <View style={styles.personInfo}>
            <Text style={styles.personName} numberOfLines={1}>{person.name}</Text>
            <Text style={styles.personSub}>{personSub}</Text>
          </View>
          <Text style={[styles.personAmount, isMutual ? styles.neutral : iOwe ? styles.negative : styles.positive]}>
            {formatMoney(Math.abs(person.amount), person.currency)}
          </Text>
        </View>

        {/* Backend IBAN'ı yalnızca en az bir grupta ona borçluysan gönderir. */}
        {person.amount <= 0 && person.iban && (
          <TouchableOpacity style={styles.ibanRow} activeOpacity={0.75} onPress={() => copyIban(person.iban)}>
            <Feather name="credit-card" size={14} color={theme.accent} />
            <Text style={styles.ibanText} numberOfLines={1} selectable>{person.iban}</Text>
            <Feather name={copiedIban === person.iban ? 'check' : 'copy'} size={14} color={theme.accent} />
          </TouchableOpacity>
        )}

        {person.groups.map(group => (
          <TouchableOpacity
            key={group.groupId}
            style={styles.breakdownRow}
            activeOpacity={0.7}
            onPress={() => openGroupPayments(group.groupId)}
          >
            <View style={styles.breakdownInfo}>
              <Text style={styles.breakdownName} numberOfLines={1}>{group.groupName}</Text>
              <Text style={styles.breakdownDirection}>
                {group.amount < 0 ? 'Sen ödeyeceksin' : 'O ödeyecek'}
              </Text>
            </View>
            {group.pendingAmount > 0 && (
              <Text style={styles.breakdownPending}>
                {formatMoney(group.pendingAmount, person.currency)} onayda
              </Text>
            )}
            <Text style={[styles.breakdownAmount, group.amount < 0 ? styles.negative : styles.positive]}>
              {formatMoney(Math.abs(group.amount), person.currency)}
            </Text>
            <Feather name="chevron-right" size={14} color={theme.textSub} />
          </TouchableOpacity>
        ))}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity style={styles.headerButton} onPress={() => navigation.goBack()}>
          <Feather name="chevron-left" size={24} color={theme.text} />
        </TouchableOpacity>
        <View>
          <Text style={styles.eyebrow}>TÜM GRUPLAR</Text>
          <Text style={styles.headerTitle}>Borç Özeti</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadSummary(); }} tintColor={theme.accent} />}
      >
        {loading ? (
          <ActivityIndicator size="large" color={theme.accent} style={styles.loader} />
        ) : (
          <>
            {totals.length === 0 ? (
              <View style={styles.totalCard}>
                <Text style={styles.totalLabel}>Henüz harcama yok</Text>
              </View>
            ) : totals.map(total => (
              <View key={total.currency} style={styles.totalCard}>
                <Text style={styles.totalLabel}>Net durum ({total.currency})</Text>
                <Text style={[styles.totalNet, total.net >= 0 ? styles.positive : styles.negative]}>
                  {formatMoney(total.net, total.currency, { signed: true })}
                </Text>
                <View style={styles.totalRow}>
                  <Text style={styles.totalSub}>Alacağın {formatMoney(total.receivable, total.currency)}</Text>
                  <Text style={styles.totalSub}>Borcun {formatMoney(total.payable, total.currency)}</Text>
                </View>
              </View>
            ))}

            {summary?.pendingToConfirm > 0 && (
              <View style={styles.pendingBanner}>
                <Feather name="clock" size={16} color={theme.amber} />
                <Text style={styles.pendingText}>
                  {summary.pendingToConfirm} ödeme senin onayını bekliyor. İlgili grubun Ödemeler ekranından onaylayabilirsin.
                </Text>
              </View>
            )}

            <Text style={styles.sectionTitle}>Ödemen gerekenler</Text>
            {debts.length === 0
              ? <Text style={styles.emptyText}>Kimseye borcun yok.</Text>
              : debts.map(renderPerson)}

            <Text style={styles.sectionTitle}>Sana ödenecekler</Text>
            {credits.length === 0
              ? <Text style={styles.emptyText}>Kimsenin sana borcu yok.</Text>
              : credits.map(renderPerson)}

            {mutual.length > 0 && (
              <>
                <Text style={styles.sectionTitle}>Karşılıklı borçlar</Text>
                {mutual.map(renderPerson)}
              </>
            )}

            {groups.length > 0 && (
              <>
                <Text style={styles.sectionTitle}>Gruplara göre</Text>
                {groups.map(group => (
                  <TouchableOpacity
                    key={group.groupId}
                    style={styles.groupRow}
                    activeOpacity={0.75}
                    onPress={() => openGroupPayments(group.groupId)}
                  >
                    <View style={styles.groupInfo}>
                      <Text style={styles.groupName} numberOfLines={1}>{group.groupName}</Text>
                      {group.isExpired && <Text style={styles.groupExpired}>Süresi doldu</Text>}
                    </View>
                    <Text style={[
                      styles.groupBalance,
                      group.balance > 0 ? styles.positive : group.balance < 0 ? styles.negative : styles.neutral,
                    ]}>
                      {group.balance === 0 ? 'Ödeşildi' : formatMoney(group.balance, group.currency, { signed: true })}
                    </Text>
                    <Feather name="chevron-right" size={16} color={theme.textSub} />
                  </TouchableOpacity>
                ))}
              </>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 14,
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
  eyebrow: { color: theme.accent, fontSize: theme.type.xs, fontWeight: theme.weight.bold, letterSpacing: 1.3 },
  headerTitle: { color: theme.text, fontSize: theme.type.h2, fontWeight: theme.weight.bold, marginTop: 2 },
  content: { paddingHorizontal: 18, paddingBottom: 40 },
  loader: { marginTop: 60 },
  totalCard: {
    backgroundColor: theme.accentBg,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: theme.accent + '33',
    padding: 18,
    marginBottom: 10,
  },
  totalLabel: { color: theme.textSub, fontSize: theme.type.sm, fontWeight: theme.weight.bold },
  totalNet: { fontSize: theme.type.h1, fontWeight: theme.weight.bold, marginTop: 4 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, gap: 10 },
  totalSub: { color: theme.textSub, fontSize: theme.type.sm, fontWeight: theme.weight.medium },
  positive: { color: theme.accent },
  negative: { color: theme.red },
  neutral: { color: theme.textSub },
  pendingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 16,
    backgroundColor: theme.amber + '18',
    borderWidth: 1,
    borderColor: theme.amber + '44',
    marginTop: 4,
  },
  pendingText: { flex: 1, color: theme.amber, fontSize: theme.type.sm, fontWeight: theme.weight.medium, lineHeight: 17 },
  sectionTitle: { color: theme.text, fontSize: theme.type.lg, fontWeight: theme.weight.bold, marginTop: 22, marginBottom: 10 },
  emptyText: { color: theme.textSub, fontSize: theme.type.md, fontWeight: theme.weight.medium },
  personCard: {
    backgroundColor: theme.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 14,
    marginBottom: 10,
  },
  personHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  personInfo: { flex: 1, minWidth: 0 },
  personName: { color: theme.text, fontSize: theme.type.lg, fontWeight: theme.weight.bold },
  personSub: { color: theme.textSub, fontSize: theme.type.sm, fontWeight: theme.weight.medium, marginTop: 2 },
  personAmount: { fontSize: theme.type.lg, fontWeight: theme.weight.bold },
  ibanRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
  },
  ibanText: { flex: 1, color: theme.text, fontSize: theme.type.md, fontWeight: theme.weight.bold },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: theme.border,
  },
  breakdownInfo: { flex: 1, minWidth: 0 },
  breakdownDirection: { color: theme.textDim, fontSize: theme.type.xs, fontWeight: theme.weight.medium, marginTop: 2 },
  breakdownName: { color: theme.textSub, fontSize: theme.type.md, fontWeight: theme.weight.medium },
  breakdownPending: { color: theme.amber, fontSize: theme.type.xs, fontWeight: theme.weight.bold },
  breakdownAmount: { color: theme.text, fontSize: theme.type.md, fontWeight: theme.weight.bold },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 14,
    marginBottom: 8,
  },
  groupInfo: { flex: 1, minWidth: 0 },
  groupName: { color: theme.text, fontSize: theme.type.base, fontWeight: theme.weight.bold },
  groupExpired: { color: theme.amber, fontSize: theme.type.xs, fontWeight: theme.weight.medium, marginTop: 2 },
  groupBalance: { fontSize: theme.type.base, fontWeight: theme.weight.bold },
});
