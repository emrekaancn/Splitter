import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  RefreshControl, ActivityIndicator, Alert
} from 'react-native';
import { Feather } from '../components/PhosphorIcon';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import { theme } from '../theme.js';
import { apiFetch } from '../api/client';
import { formatMoney } from '../utils/money';
import { DEFAULT_CURRENCY, getCurrency } from '../constants/currencies';


const BAR_WIDTH = 30;


export default function ActivityScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const userId = user?.id ?? user?.Id ?? user?.userId;
  const [viewMode, setViewMode] = useState('day'); // 'day', 'week', 'month'
  const [activityData, setActivityData] = useState([]);
  // null → sunucu, kullanıcının en çok harcama payı olan grubun birimini seçer.
  const [selectedCurrency, setSelectedCurrency] = useState(null);
  const [activeCurrency, setActiveCurrency] = useState(DEFAULT_CURRENCY);
  const [currencies, setCurrencies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(useCallback(() => {
    fetchActivityData();
  }, [viewMode, userId, selectedCurrency]));

  const fetchActivityData = async () => {
    if (!userId) {
      Alert.alert('Hata', 'Kullanıcı girişi gerekli');
      setLoading(false);
      setRefreshing(false);
      return;
    }

    setLoading(true);
    try {
      // Gün/hafta sınırları cihazın saat diliminde hesaplansın.
      const tzOffset = new Date().getTimezoneOffset();
      const params = new URLSearchParams({ view: viewMode, tzOffset: String(tzOffset) });
      if (selectedCurrency) params.append('currency', selectedCurrency);

      const data = await apiFetch(`/api/activity/user/${userId}?${params.toString()}`);
      setActivityData(Array.isArray(data?.items) ? data.items : []);
      setActiveCurrency(data?.currency || DEFAULT_CURRENCY);
      setCurrencies(Array.isArray(data?.currencies) ? data.currencies : []);
    } catch (error) {
      console.log('Activity fetch error:', error);
      setActivityData([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchActivityData();
  };

  const getMaxValue = () => {
    const allValues = activityData.flatMap(d => [d.income, d.expenses]);
    return Math.max(...allValues, 100);
  };

  const renderBarChart = () => {
    const maxValue = getMaxValue();
    const chartHeight = 200;

    return (
      <View style={styles.chartContainer}>
        <View style={styles.chartArea}>
          {/* Y ekseni: üstte en büyük değer */}
          <View style={styles.yAxis}>
            {[100, 75, 50, 25, 0].map((percentage) => (
              <Text key={percentage} style={styles.yAxisLabel}>
                {Math.round(maxValue * percentage / 100).toLocaleString('tr-TR')}
              </Text>
            ))}
          </View>

          {/* Sütunlar: tüm aralıklar ekrana eşit dağılır */}
          <View style={styles.barsContainer}>
            {activityData.map((item, index) => (
              <View key={index} style={styles.barGroup}>
                <View style={styles.bars}>
                  {/* Income bar (green) */}
                  <View
                    style={[
                      styles.bar,
                      styles.incomeBar,
                      {
                        height: (item.income / maxValue) * chartHeight,
                      }
                    ]}
                  />
                  {/* Expenses bar (red) */}
                  <View
                    style={[
                      styles.bar,
                      styles.expenseBar,
                      {
                        height: (item.expenses / maxValue) * chartHeight,
                      }
                    ]}
                  />
                </View>
                <Text style={styles.barLabel} numberOfLines={2}>{item.label}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Legend */}
        <View style={styles.legend}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: theme.accent }]} />
            <Text style={styles.legendText}>Gelir</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: theme.red }]} />
            <Text style={styles.legendText}>Payına düşen</Text>
          </View>
        </View>
      </View>
    );
  };

  const renderViewToggle = () => (
    <View style={styles.viewToggle}>
      {[
        { key: 'day', label: 'Gün' },
        { key: 'week', label: 'Hafta' },
        { key: 'month', label: 'Ay' }
      ].map((mode) => (
        <TouchableOpacity
          key={mode.key}
          style={[
            styles.toggleButton,
            viewMode === mode.key && styles.toggleButtonActive
          ]}
          onPress={() => setViewMode(mode.key)}
        >
          <Text style={[
            styles.toggleButtonText,
            viewMode === mode.key && styles.toggleButtonTextActive
          ]}>
            {mode.label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  // Birden fazla para birimindeki gruplar için birim seçici; tutarlar birimler arasında toplanmaz.
  const renderCurrencySelector = () => {
    if (currencies.length < 2) return null;

    return (
      <View style={styles.currencyRow}>
        {currencies.map(code => {
          const active = code === activeCurrency;
          return (
            <TouchableOpacity
              key={code}
              style={[styles.currencyChip, active && styles.currencyChipActive]}
              activeOpacity={0.8}
              onPress={() => setSelectedCurrency(code)}
            >
              <Text style={[styles.currencyChipText, active && styles.currencyChipTextActive]}>
                {getCurrency(code).symbol} {code}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    );
  };

  const renderSummary = () => {
    const totalIncome = activityData.reduce((sum, item) => sum + item.income, 0);
    const totalExpenses = activityData.reduce((sum, item) => sum + item.expenses, 0);
    const netAmount = totalIncome - totalExpenses;

    return (
      <View style={styles.summaryCard}>
        <View style={styles.summaryRow}>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>Toplam Gelir</Text>
            <Text style={styles.summaryValueIncome}>{formatMoney(totalIncome, activeCurrency)}</Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>Payına Düşen</Text>
            <Text style={styles.summaryValueExpense}>{formatMoney(totalExpenses, activeCurrency)}</Text>
          </View>
        </View>
        <View style={styles.netRow}>
          <Text style={styles.netLabel}>Net Durum</Text>
          <Text style={[
            styles.netValue,
            netAmount >= 0 ? styles.netPositive : styles.netNegative
          ]}>
            {formatMoney(netAmount, activeCurrency, { signed: true })}
          </Text>
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
          <Text style={styles.headerTitle}>ANALİZ</Text>
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.accent} />
          <Text style={styles.loadingText}>Aktivite yükleniyor...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Text style={styles.headerTitle}>ANALİZ</Text>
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
        {/* View Toggle */}
        {renderViewToggle()}

        {/* Para birimi */}
        {renderCurrencySelector()}

        {/* Summary Card */}
        {renderSummary()}

        {/* Bar Chart */}
        {renderBarChart()}

        {/* Empty State */}
        {activityData.length === 0 && (
          <View style={styles.emptyState}>
            <Feather name="bar-chart-2" size={48} color={theme.textDim} />
            <Text style={styles.emptyTitle}>Henüz aktivite yok</Text>
            <Text style={styles.emptySub}>Grup harcamaları yapmaya başla</Text>
          </View>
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
    gap: 12,
  },
  viewToggle: {
    flexDirection: 'row',
    backgroundColor: theme.card,
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: theme.border,
  },
  toggleButton: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  toggleButtonActive: {
    backgroundColor: theme.accent,
  },
  toggleButtonText: {
    fontSize: theme.type.sm,
    fontWeight: theme.weight.medium,
    color: theme.textSub,
  },
  toggleButtonTextActive: {
    color: theme.onAccent,
  },
  currencyRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  currencyChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
  },
  currencyChipActive: {
    backgroundColor: theme.accentGlow,
    borderColor: theme.accent,
  },
  currencyChipText: {
    color: theme.textSub,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.bold,
  },
  currencyChipTextActive: {
    color: theme.accent,
  },
  summaryCard: {
    backgroundColor: theme.card,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.border,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: theme.type.sm,
    color: theme.textSub,
    marginBottom: 4,
  },
  summaryValueIncome: {
    fontSize: theme.type.lg,
    fontWeight: theme.weight.medium,
    color: theme.accent,
  },
  summaryValueExpense: {
    fontSize: theme.type.lg,
    fontWeight: theme.weight.medium,
    color: theme.red,
  },
  netRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: theme.border,
  },
  netLabel: {
    fontSize: theme.type.base,
    fontWeight: theme.weight.medium,
    color: theme.text,
  },
  netValue: {
    fontSize: theme.type.xl,
    fontWeight: theme.weight.medium,
  },
  netPositive: {
    color: theme.accent,
  },
  netNegative: {
    color: theme.red,
  },
  chartContainer: {
    backgroundColor: theme.card,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.border,
  },
  chartArea: {
    flexDirection: 'row',
    marginBottom: 16,
  },
  yAxis: {
    width: 44,
    height: 200,
    justifyContent: 'space-between',
    marginRight: theme.space.sm,
  },
  yAxisLabel: {
    fontSize: theme.type.xs,
    color: theme.textDim,
    textAlign: 'right',
  },
  barsContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-around',
  },
  barGroup: {
    flex: 1,
    alignItems: 'center',
  },
  bars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 200,
    gap: 4,
  },
  bar: {
    width: BAR_WIDTH / 2,
    borderRadius: 4,
  },
  incomeBar: {
    backgroundColor: theme.accent,
  },
  expenseBar: {
    backgroundColor: theme.red,
  },
  barLabel: {
    fontSize: theme.type.xs,
    color: theme.textSub,
    marginTop: 8,
    textAlign: 'center',
  },
  legend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 20,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: theme.type.sm,
    color: theme.textSub,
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
});
