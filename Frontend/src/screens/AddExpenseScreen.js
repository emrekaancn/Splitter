import { useEffect, useMemo, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, Image,
  StyleSheet, Alert, ScrollView, Modal, Pressable
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather, MaterialCommunityIcons } from '../components/PhosphorIcon';
import SpringPressable from '../components/SpringPressable';
import { theme } from '../theme.js';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch } from '../api/client';
import { getGroupIconOption, getGroupPhotoUri } from '../constants/groupIcons';
import { DEFAULT_CURRENCY, getCurrency } from '../constants/currencies';
import { formatMoney, parseAmount, toAmountInput } from '../utils/money';

const CATEGORY_GROUPS = [
  { key: 'transport', title: 'Ulaşım', icon: 'navigation', color: '#22d3ee', options: ['Araba', 'Taksi', 'Otobüs', 'Metro', 'Tren', 'Uçak', 'Yakıt', 'Otopark', 'Other'] },
  { key: 'home', title: 'Home', icon: 'home', color: '#f59e0b', options: ['Kira', 'Fatura', 'Tamir', 'Mobilya', 'Temizlik', 'Aidat', 'Bahçe', 'Other'] },
  { key: 'food', title: 'Yiyecek & İçecek', icon: 'silverware-fork-knife', iconSet: 'MaterialCommunityIcons', color: '#10b981', options: ['Yemek', 'Market', 'İçecek', 'Kahve', 'Tatlı', 'Atıştırmalık', 'Other'] },
  { key: 'stay', title: 'Konaklama', icon: 'map-pin', color: '#818cf8', options: ['Otel', 'Airbnb', 'Hostel', 'Kamp', 'Resort', 'Other'] },
  { key: 'fun', title: 'Eğlence', icon: 'music', color: '#ec4899', options: ['Sinema', 'Konser', 'Bar', 'Oyun', 'Spor Etkinliği', 'Müze', 'Other'] },
  { key: 'shopping', title: 'Alışveriş', icon: 'shopping-bag', color: '#f97316', options: ['Giyim', 'Elektronik', 'Hediye', 'Kozmetik', 'Ev Eşyası', 'Aksesuar', 'Other'] },
  { key: 'health', title: 'Sağlık', icon: 'plus', color: '#ef4444', options: ['Doktor', 'İlaç', 'Diş', 'Terapi', 'Spor Salonu', 'Sigorta', 'Other'] },
  { key: 'education', title: 'Eğitim', icon: 'edit-3', color: '#a855f7', options: ['Kurs', 'Kitap', 'Okul', 'Online Eğitim', 'Sertifika', 'Other'] },
  { key: 'work', title: 'İş', icon: 'briefcase', color: '#3b82f6', options: ['Ofis', 'Toplantı', 'Yazılım', 'Ekipman', 'Kargo', 'Other'] },
  { key: 'personal', title: 'Kişisel', icon: 'user', color: '#eab308', options: ['Bakım', 'Kuaför', 'Hobi', 'Abonelik', 'Bağış', 'Other'] },
  { key: 'finance', title: 'Finans', icon: 'credit-card', color: '#14b8a6', options: ['Banka Ücreti', 'Vergi', 'Komisyon', 'Borç', 'Yatırım', 'Other'] },
];

const CategoryGroupIcon = ({ group, size = 18, color }) => {
  const iconColor = color || group?.color || theme.accent;
  if (group?.iconSet === 'MaterialCommunityIcons') {
    return <MaterialCommunityIcons name={group.icon} size={size} color={iconColor} />;
  }

  return <Feather name={group?.icon || 'circle'} size={size} color={iconColor} />;
};

const GroupTypeIcon = ({ option, size, color }) => {
  if (option.iconSet === 'MaterialCommunityIcons') {
    return <MaterialCommunityIcons name={option.icon} size={size} color={color} />;
  }

  return <Feather name={option.icon} size={size} color={color} />;
};

const SPLIT_TYPES = [
  { key: 'equal', label: 'Eşit', hint: 'Seçilen kişiler arasında eşit bölünür.' },
  { key: 'exact', label: 'Tutar', hint: 'Her kişinin payını tutar olarak gir; toplam harcamaya eşit olmalı.' },
  { key: 'percentage', label: 'Yüzde', hint: 'Her kişinin yüzdesini gir; toplam 100 olmalı.' },
  { key: 'shares', label: 'Pay', hint: 'Pay oranı gir: 2 pay alan, 1 pay alanın iki katını öder.' },
];

// "12,5" / "12.5" → 12.5; geçersizse NaN
const parseNumber = (text) => {
  const normalized = String(text ?? '').trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(normalized)) return NaN;
  return Number(normalized);
};

const formatNumberInput = (value) => String(Number(value)).replace('.', ',');

// Backend ile aynı: kuruş üzerinden en büyük kalan yöntemi (yalnızca önizleme için).
const allocateCents = (totalCents, weights) => {
  const weightSum = weights.reduce((sum, w) => sum + w, 0);
  if (weightSum <= 0 || totalCents <= 0) return weights.map(() => 0);
  const exact = weights.map(w => (totalCents * w) / weightSum);
  const result = exact.map(Math.floor);
  let leftover = totalCents - result.reduce((sum, c) => sum + c, 0);
  exact
    .map((value, index) => ({ index, remainder: value - Math.floor(value) }))
    .filter(item => weights[item.index] > 0)
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index)
    .forEach(item => {
      if (leftover > 0) {
        result[item.index] += 1;
        leftover -= 1;
      }
    });
  return result;
};

const findCategoryGroupKey = (category) => {
  const group = CATEGORY_GROUPS.find(item =>
    item.options.includes(category) || category?.startsWith(`${item.title} - `));
  return group?.key ?? null;
};

/** Seçili katılımcılar için kişi başı payları (kuruş) ve doğrulama özetini hesaplar. */
const computeSplitPreview = ({ amountCents, splitType, participants, values, currencyCode }) => {
  const shares = {};
  if (participants.length === 0) {
    return { shares, valid: false, summary: 'En az bir kişi seçmelisin.' };
  }

  if (splitType === 'equal') {
    const cents = allocateCents(amountCents, participants.map(() => 1));
    participants.forEach((p, i) => { shares[p.id] = cents[i]; });
    return { shares, valid: amountCents > 0, summary: null };
  }

  if (splitType === 'exact') {
    let sum = 0;
    let allValid = true;
    participants.forEach(p => {
      const value = parseAmount(values[p.id]);
      if (Number.isFinite(value)) {
        shares[p.id] = Math.round(value * 100);
        sum += shares[p.id];
      } else {
        shares[p.id] = null;
        allValid = false;
      }
    });
    const remaining = amountCents - sum;
    if (!allValid) return { shares, valid: false, summary: 'Her kişi için geçerli bir tutar gir.' };
    if (remaining === 0) return { shares, valid: amountCents > 0, summary: 'Tutarlar harcamayla eşleşiyor.' };
    return {
      shares,
      valid: false,
      summary: remaining > 0
        ? `Dağıtılacak: ${formatMoney(remaining / 100, currencyCode)}`
        : `Fazla: ${formatMoney(-remaining / 100, currencyCode)}`,
    };
  }

  const weights = participants.map(p => parseNumber(values[p.id]));
  if (weights.some(w => !Number.isFinite(w))) {
    participants.forEach(p => { shares[p.id] = null; });
    return {
      shares,
      valid: false,
      summary: splitType === 'percentage' ? 'Her kişi için bir yüzde gir.' : 'Her kişi için bir pay gir.',
    };
  }

  const cents = allocateCents(amountCents, weights);
  participants.forEach((p, i) => { shares[p.id] = cents[i]; });
  const total = weights.reduce((sum, w) => sum + w, 0);

  if (splitType === 'percentage') {
    const ok = Math.abs(total - 100) <= 0.01;
    return {
      shares,
      valid: ok && amountCents > 0,
      summary: ok ? 'Yüzdeler tamam (%100).' : `Yüzdelerin toplamı %${formatNumberInput(Math.round(total * 100) / 100)} — 100 olmalı.`,
    };
  }

  return {
    shares,
    valid: total > 0 && amountCents > 0,
    summary: total > 0 ? `Toplam ${formatNumberInput(total)} pay` : 'En az bir kişinin payı sıfırdan büyük olmalı.',
  };
};

export default function AddExpenseScreen({ route, navigation }) {
  const { user } = useAuth();
  const userId = user?.id ?? user?.Id ?? user?.userId;
  const initialGroupId = route.params?.groupId;
  const editingExpenseId = route.params?.expenseId ?? null;
  const isEditing = editingExpenseId != null;

  const [groups, setGroups] = useState([]);
  const [selectedGroupId, setSelectedGroupId] = useState(initialGroupId ?? null);
  const [showGroupDropdown, setShowGroupDropdown] = useState(false);
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);
  const [selectedCategoryGroupKey, setSelectedCategoryGroupKey] = useState(CATEGORY_GROUPS[0].key);
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [categoryGroupKey, setCategoryGroupKey] = useState(null);
  const [members, setMembers] = useState([]);
  const [paidByUserId, setPaidByUserId] = useState(null);
  const [splitType, setSplitType] = useState('equal');
  const [selectedIds, setSelectedIds] = useState([]);
  const [splitValues, setSplitValues] = useState({});
  const [saving, setSaving] = useState(false);
  const [loadingExpense, setLoadingExpense] = useState(isEditing);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [successExpense, setSuccessExpense] = useState(null);

  const selectedGroup = groups.find(group => group.id === selectedGroupId);
  const currencyCode = selectedGroup?.currency || DEFAULT_CURRENCY;
  const currency = getCurrency(currencyCode);
  const selectedCategoryGroup = CATEGORY_GROUPS.find(group => group.key === selectedCategoryGroupKey) || CATEGORY_GROUPS[0];
  const committedCategoryGroup = CATEGORY_GROUPS.find(group => group.key === categoryGroupKey);
  const selectedCategoryLabel = category || 'Kategori seçin';
  const currentSplitType = SPLIT_TYPES.find(type => type.key === splitType) || SPLIT_TYPES[0];
  const participants = useMemo(
    () => members.filter(member => selectedIds.includes(member.id)),
    [members, selectedIds]
  );
  const allSelected = members.length > 0 && participants.length === members.length;

  const parsedAmount = parseAmount(amount);
  const amountCents = Number.isFinite(parsedAmount) ? Math.round(parsedAmount * 100) : 0;
  const preview = useMemo(
    () => computeSplitPreview({ amountCents, splitType, participants, values: splitValues, currencyCode }),
    [amountCents, splitType, participants, splitValues, currencyCode]
  );

  useEffect(() => {
    fetchGroups();
    if (isEditing) loadExpense();
  }, [userId]);

  useEffect(() => {
    if (selectedGroupId) fetchMembers(selectedGroupId);
    else setMembers([]);
  }, [selectedGroupId]);

  const fetchGroups = async () => {
    if (!userId) {
      setGroups([]);
      setSelectedGroupId(null);
      return;
    }

    try {
      const data = await apiFetch(`/api/Split/users/${userId}/groups`);
      // Süresi dolan gruplara harcama eklenemez (düzenlemede de backend reddeder).
      const groupList = (Array.isArray(data) ? data : []).filter(group => !group.isExpired);
      setGroups(groupList);

      // route'tan grup geldiyse onu, yoksa ilk grubu seç
      let nextGroupId = selectedGroupId;
      if (nextGroupId && !groupList.some(group => group.id === nextGroupId)) {
        nextGroupId = null;
      }
      if (!nextGroupId && groupList.length > 0) {
        nextGroupId = groupList[0].id;
      }
      setSelectedGroupId(nextGroupId ?? null);
    } catch (e) {
      Alert.alert('Hata', e.message || 'Gruplar yüklenemedi');
    }
  };

  const fetchMembers = async (groupId) => {
    try {
      const data = await apiFetch(`/api/Split/groups/${groupId}/members`);
      const list = Array.isArray(data) ? data : [];
      setMembers(list);

      // Yeni harcamada varsayılan: ödeyen ben, herkes arasında eşit.
      if (!isEditing) {
        const ids = list.map(member => member.id);
        setPaidByUserId(ids.includes(userId) ? userId : ids[0] ?? null);
        setSelectedIds(ids);
        setSplitValues({});
      }
    } catch (e) {
      setMembers([]);
      Alert.alert('Hata', e.message || 'Grup üyeleri yüklenemedi');
    }
  };

  const loadExpense = async () => {
    try {
      const expense = await apiFetch(`/api/Split/groups/${initialGroupId}/expenses/${editingExpenseId}`);
      const type = expense.splitType || 'equal';
      setAmount(toAmountInput(expense.amount));
      setCategory(expense.category || '');
      setCategoryGroupKey(findCategoryGroupKey(expense.category));
      setDescription(expense.description || '');
      setPaidByUserId(expense.paidByUserId);
      setSplitType(type);
      setSelectedIds((expense.shares || []).map(share => share.userId));
      setSplitValues(Object.fromEntries(
        (expense.shares || [])
          .filter(share => share.value !== null && share.value !== undefined)
          .map(share => [share.userId, type === 'exact' ? toAmountInput(share.value) : formatNumberInput(share.value)])
      ));
    } catch (e) {
      Alert.alert('Hata', e.message || 'Harcama yüklenemedi');
      navigation.goBack();
    } finally {
      setLoadingExpense(false);
    }
  };

  const selectGroup = (groupId) => {
    setSelectedGroupId(groupId);
    setShowGroupDropdown(false);
  };

  const toggleParticipant = (memberId) => {
    setSelectedIds(current => (
      current.includes(memberId)
        ? current.filter(id => id !== memberId)
        : [...current, memberId]
    ));
  };

  const toggleAllParticipants = () => {
    setSelectedIds(allSelected ? [] : members.map(member => member.id));
  };

  const changeSplitType = (nextType) => {
    setSplitType(nextType);
    setSplitValues({});
  };

  const setSplitValue = (memberId, text) => {
    setSplitValues(current => ({ ...current, [memberId]: text }));
  };

  const memberLabel = (member) => (member.id === userId ? 'Ben' : (member.name || member.username));

  const selectCategory = (nextCategory) => {
    const groupTitle = selectedCategoryGroup.title;
    setCategory(nextCategory === 'Other' ? `${groupTitle} - Other` : nextCategory);
    setCategoryGroupKey(selectedCategoryGroup.key);
    setShowCategoryDropdown(false);
  };

  const openCategoryDropdown = () => {
    setSelectedCategoryGroupKey(categoryGroupKey || CATEGORY_GROUPS[0].key);
    setShowCategoryDropdown(true);
  };

  const isCategoryOptionSelected = (option) => {
    if (categoryGroupKey !== selectedCategoryGroup.key) {
      return false;
    }

    return option === 'Other'
      ? category === `${selectedCategoryGroup.title} - Other`
      : category === option;
  };

  const saveExpense = async () => {
    if (saving) return;

    if (!selectedGroupId) {
      Alert.alert('Eksik bilgi', 'Bir grup seçmelisin.');
      return;
    }

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      Alert.alert('Geçersiz tutar', 'Tutarı 125,50 biçiminde gir.');
      return;
    }

    if (!category.trim()) {
      Alert.alert('Eksik bilgi', 'Bir kategori seçmelisin.');
      return;
    }

    if (!paidByUserId) {
      Alert.alert('Eksik bilgi', 'Harcamayı kimin ödediğini seçmelisin.');
      return;
    }

    if (!preview.valid) {
      Alert.alert('Bölüşüm tamamlanmadı', preview.summary || 'Bölüşümü kontrol et.');
      return;
    }

    const body = {
      amount: parsedAmount,
      category: category.trim(),
      description: description.trim() || null,
      paidByUserId,
      splitType,
      participants: participants.map(member => ({
        userId: member.id,
        value: splitType === 'equal'
          ? null
          : splitType === 'exact'
            ? parseAmount(splitValues[member.id])
            : parseNumber(splitValues[member.id]),
      })),
    };

    setSaving(true);
    try {
      await apiFetch(
        isEditing
          ? `/api/Split/groups/${selectedGroupId}/expenses/${editingExpenseId}`
          : `/api/Split/groups/${selectedGroupId}/expenses`,
        {
          method: isEditing ? 'PUT' : 'POST',
          body,
          errorMessage: isEditing ? 'Harcama güncellenemedi' : 'Harcama eklenemedi',
        }
      );
      setSuccessExpense({
        amount: parsedAmount,
        currency: currencyCode,
        category,
        groupId: selectedGroupId,
        groupName: selectedGroup?.name || 'Grup',
      });
      setShowSuccessModal(true);
    } catch (e) {
      Alert.alert('Hata', e.message || (isEditing ? 'Harcama güncellenemedi' : 'Harcama eklenemedi'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        {navigation.canGoBack() && (
          <TouchableOpacity
            style={styles.backButton}
            activeOpacity={0.72}
            onPress={() => navigation.goBack()}
          >
            <Feather name="arrow-left" size={25} color="#fff" />
          </TouchableOpacity>
        )}
        <Text style={styles.title}>{isEditing ? 'Harcamayı Düzenle' : 'Harcama Ekle'}</Text>
        <Text style={styles.subtitle}>
          {isEditing ? 'Tutarı, ödeyeni veya bölüşümü güncelle' : 'Kim ödedi, kimler arasında bölünecek?'}
        </Text>
      </View>

      <View style={styles.form}>
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Hangi gruba eklenecek?</Text>
          <TouchableOpacity
            style={[styles.dropdown, isEditing && styles.dropdownDisabled]}
            disabled={isEditing}
            onPress={() => setShowGroupDropdown(true)}
          >
            <Text style={styles.dropdownText}>
              {selectedGroupId ? groups.find(g => g.id === selectedGroupId)?.name || 'Grup seçin' : 'Grup seçin'}
            </Text>
            {!isEditing && <Text style={styles.dropdownArrow}>▼</Text>}
          </TouchableOpacity>
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Tutar</Text>
          <View style={styles.inputWrapper}>
            <TextInput
              style={styles.input}
              placeholder="0,00"
              placeholderTextColor={theme.textDim}
              keyboardType="decimal-pad"
              value={amount}
              onChangeText={setAmount}
            />
            <View style={styles.currencyPill}>
              <Text style={styles.currencyPillText}>{currency.symbol}</Text>
              <Text style={styles.currencyPillCode}>{currency.code}</Text>
            </View>
          </View>
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Kategori & Açıklama</Text>
          <View style={styles.categoryDescriptionRow}>
            <TouchableOpacity
              style={styles.categoryHalf}
              activeOpacity={0.78}
              onPress={openCategoryDropdown}
            >
              <View style={[
                styles.categorySelectorIcon,
                committedCategoryGroup && {
                  backgroundColor: `${committedCategoryGroup.color}22`,
                  borderColor: `${committedCategoryGroup.color}44`,
                }
              ]}>
                {category ? (
                  <CategoryGroupIcon group={committedCategoryGroup} size={20} />
                ) : (
                  <Text style={styles.categorySelectorIconText}>+</Text>
                )}
              </View>
              <View style={styles.categorySelectorCopy}>
                <Text style={[
                  styles.categorySelectorText,
                  !category && styles.categorySelectorPlaceholder
                ]}>
                  {selectedCategoryLabel}
                </Text>
                <Text style={styles.categorySelectorSubtext}>
                  {category ? committedCategoryGroup?.title : 'Kategori seç'}
                </Text>
              </View>
              <Text style={styles.categorySelectorArrow}>⌄</Text>
            </TouchableOpacity>

            <View style={styles.categoryDivider} />

            <TextInput
              style={styles.descriptionHalf}
              placeholder="Açıklama..."
              placeholderTextColor={theme.textDim}
              value={description}
              onChangeText={setDescription}
              multiline
              textAlignVertical="top"
            />
          </View>
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Kim ödedi?</Text>
          {members.length === 0 ? (
            <Text style={styles.splitHint}>Grup üyeleri yükleniyor...</Text>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {members.map(member => {
                const selected = member.id === paidByUserId;
                return (
                  <TouchableOpacity
                    key={member.id}
                    style={[styles.chip, selected && styles.chipSelected]}
                    activeOpacity={0.78}
                    onPress={() => setPaidByUserId(member.id)}
                  >
                    {selected && <Feather name="check" size={14} color={theme.onAccent} />}
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]} numberOfLines={1}>
                      {memberLabel(member)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </View>

        <View style={styles.inputGroup}>
          <View style={styles.labelRow}>
            <Text style={[styles.label, styles.labelInline]}>Nasıl bölünsün?</Text>
            {members.length > 0 && (
              <TouchableOpacity onPress={toggleAllParticipants} activeOpacity={0.7}>
                <Text style={styles.linkText}>{allSelected ? 'Seçimi temizle' : 'Herkesi seç'}</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.segment}>
            {SPLIT_TYPES.map(type => {
              const active = type.key === splitType;
              return (
                <TouchableOpacity
                  key={type.key}
                  style={[styles.segmentItem, active && styles.segmentItemActive]}
                  activeOpacity={0.8}
                  onPress={() => changeSplitType(type.key)}
                >
                  <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{type.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <Text style={styles.splitHint}>{currentSplitType.hint}</Text>

          <View style={styles.participantList}>
            {members.map((member, index) => {
              const selected = selectedIds.includes(member.id);
              const shareCents = preview.shares[member.id];
              const valueSuffix = splitType === 'exact' ? currency.symbol : splitType === 'percentage' ? '%' : 'pay';

              return (
                <View
                  key={member.id}
                  style={[
                    styles.participantRow,
                    index === members.length - 1 && styles.participantRowLast,
                  ]}
                >
                  <TouchableOpacity
                    style={styles.participantToggle}
                    activeOpacity={0.75}
                    onPress={() => toggleParticipant(member.id)}
                  >
                    <View style={[styles.checkbox, selected && styles.checkboxOn]}>
                      {selected && <Feather name="check" size={14} color={theme.onAccent} />}
                    </View>
                    <Text
                      style={[styles.participantName, !selected && styles.participantNameOff]}
                      numberOfLines={1}
                    >
                      {memberLabel(member)}
                    </Text>
                  </TouchableOpacity>

                  {selected && splitType !== 'equal' && (
                    <View style={styles.valueInputWrap}>
                      <TextInput
                        style={styles.valueInput}
                        keyboardType="decimal-pad"
                        placeholder="0"
                        placeholderTextColor={theme.textDim}
                        value={splitValues[member.id] ?? ''}
                        onChangeText={(text) => setSplitValue(member.id, text)}
                      />
                      <Text style={styles.valueSuffix}>{valueSuffix}</Text>
                    </View>
                  )}

                  <Text style={[styles.participantShare, !selected && styles.participantNameOff]}>
                    {selected && shareCents !== null && shareCents !== undefined
                      ? formatMoney(shareCents / 100, currencyCode)
                      : '—'}
                  </Text>
                </View>
              );
            })}
          </View>

          {preview.summary && (
            <Text style={[styles.splitSummary, !preview.valid && styles.splitSummaryError]}>
              {preview.summary}
            </Text>
          )}
        </View>

        <View style={styles.buttonGlow}>
          <SpringPressable
            style={[styles.buttonPressable, (saving || loadingExpense) && styles.buttonDisabled]}
            onPress={saveExpense}
            disabled={saving || loadingExpense}
          >
            <LinearGradient
              colors={['#07442aff', '#00d98a', '#00a86b']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.button}
            >
              <View style={styles.buttonCopy}>
                <Text style={styles.buttonText}>
                  {saving ? 'Kaydediliyor...' : isEditing ? 'Değişiklikleri Kaydet' : 'Harcamayı Ekle'}
                </Text>
                <Text style={styles.buttonSubtext}>
                  {formatMoney(amountCents / 100, currencyCode)} · {participants.length} kişi
                </Text>
              </View>
              <View style={styles.buttonIconBubble}>
                <Text style={styles.buttonIcon}>+</Text>
              </View>
            </LinearGradient>
          </SpringPressable>
        </View>
      </View>

      <Modal
        visible={showGroupDropdown}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowGroupDropdown(false)}
      >
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdropPressable} onPress={() => setShowGroupDropdown(false)} />
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Grup Seç</Text>
              <TouchableOpacity 
                style={styles.modalCloseButton}
                onPress={() => setShowGroupDropdown(false)}
              >
                <Text style={styles.modalCloseText}>×</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalScroll} nestedScrollEnabled>
              {groups.length === 0 ? (
                <View style={styles.modalEmptyState}>
                  <Text style={styles.modalEmptyTitle}>Grup bulunamadı</Text>
                  <Text style={styles.modalEmptySub}>Önce bir grup oluşturman gerekiyor.</Text>
                </View>
              ) : (
                groups.map(group => {
                  const iconOption = getGroupIconOption(group);
                  const iconColor = iconOption.color || theme.accent;
                  const groupPhotoUri = getGroupPhotoUri(group);

                  return (
                    <TouchableOpacity
                      key={group.id}
                      style={[
                        styles.modalOption,
                        selectedGroupId === group.id && styles.modalOptionSelected
                      ]}
                      onPress={() => selectGroup(group.id)}
                      activeOpacity={0.76}
                    >
                      <View style={styles.modalOptionContent}>
                        <View style={[
                          styles.modalOptionIcon,
                          {
                            backgroundColor: iconColor + '22',
                            borderColor: iconColor + '55',
                          }
                        ]}>
                          {groupPhotoUri ? (
                            <Image source={{ uri: groupPhotoUri }} style={styles.modalOptionImage} />
                          ) : (
                            <GroupTypeIcon option={iconOption} size={20} color={iconColor} />
                          )}
                        </View>
                        <View style={styles.modalOptionTextContainer}>
                          <Text style={[
                            styles.modalOptionText,
                            selectedGroupId === group.id && styles.modalOptionTextSelected
                          ]}>{group.name}</Text>
                          <Text style={styles.modalOptionSubtext}>
                            {group.members?.length || 0} üye
                          </Text>
                        </View>
                        {selectedGroupId === group.id && (
                          <Text style={styles.modalOptionCheck}>✓</Text>
                        )}
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showCategoryDropdown}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowCategoryDropdown(false)}
      >
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdropPressable} onPress={() => setShowCategoryDropdown(false)} />
          <View style={[styles.modalContent, styles.categoryModalContent]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Kategori Seç</Text>
              <TouchableOpacity
                style={styles.modalCloseButton}
                onPress={() => setShowCategoryDropdown(false)}
              >
                <Text style={styles.modalCloseText}>×</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.categoryPicker}>
              <ScrollView style={styles.categoryGroupList} nestedScrollEnabled>
                {CATEGORY_GROUPS.map(group => (
                  <TouchableOpacity
                    key={group.key}
                    style={[
                      styles.categoryGroupOption,
                      selectedCategoryGroupKey === group.key && styles.categoryGroupOptionSelected
                    ]}
                    onPress={() => setSelectedCategoryGroupKey(group.key)}
                  >
                    <View style={[
                      styles.categoryGroupIcon,
                      selectedCategoryGroupKey === group.key && styles.categoryGroupIconSelected
                    ]}>
                      <CategoryGroupIcon
                        group={group}
                        size={17}
                        color={selectedCategoryGroupKey === group.key ? group.color : theme.textSub}
                      />
                    </View>
                    <Text style={[
                      styles.categoryGroupText,
                      selectedCategoryGroupKey === group.key && styles.categoryGroupTextSelected
                    ]}>{group.title}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <ScrollView style={styles.categoryOptionList} nestedScrollEnabled>
                <Text style={styles.categoryOptionTitle}>{selectedCategoryGroup.title}</Text>
                {selectedCategoryGroup.options.map(option => (
                  <TouchableOpacity
                    key={option}
                    style={[
                      styles.categoryLeafOption,
                      isCategoryOptionSelected(option) && styles.categoryLeafOptionSelected
                    ]}
                    onPress={() => selectCategory(option)}
                  >
                    <Text style={[
                      styles.categoryLeafText,
                      isCategoryOptionSelected(option) && styles.categoryLeafTextSelected
                    ]}>{option}</Text>
                    {isCategoryOptionSelected(option) && (
                      <Text style={styles.modalOptionCheck}>✓</Text>
                    )}
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showSuccessModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowSuccessModal(false)}
      >
        <View style={styles.successOverlay}>
          <View style={styles.successCard}>
            <View style={styles.successIcon}>
              <Text style={styles.successIconText}>✓</Text>
            </View>
            <Text style={styles.successTitle}>
              {isEditing ? 'Harcama güncellendi' : 'Harcama başarıyla eklendi'}
            </Text>
            <Text style={styles.successSub}>
              {successExpense?.category} • {formatMoney(successExpense?.amount, successExpense?.currency)}
            </Text>
            <Text style={styles.successGroup}>{successExpense?.groupName}</Text>

            <View style={styles.successActions}>
              <TouchableOpacity
                style={styles.successSecondaryButton}
                activeOpacity={0.78}
                onPress={() => {
                  setShowSuccessModal(false);
                  navigation.goBack();
                }}
              >
                <Text style={styles.successSecondaryText}>Kapat</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.successPrimaryButton}
                activeOpacity={0.82}
                onPress={() => {
                  setShowSuccessModal(false);
                  if (isEditing) {
                    navigation.goBack();
                    return;
                  }
                  navigation.replace('GroupDetail', {
                    groupId: successExpense?.groupId,
                    groupName: successExpense?.groupName,
                  });
                }}
              >
                <Text style={styles.successPrimaryText}>Grupta Gör</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: theme.bg, 
  },
  header: {
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 32,
    backgroundColor: '#064b35',
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 8,
  },
  backButton: {
    position: 'absolute',
    left: 20,
    top: 22,
    zIndex: 2,
    padding: 4,
  },
  title: { 
    fontSize: 28, 
    fontWeight: '800', 
    color: '#fff', 
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.8)',
    textAlign: 'center',
    fontWeight: '500',
  },
  form: {
    paddingHorizontal: 24,
    paddingTop: 32,
  },
  inputGroup: {
    marginBottom: 24,
  },
  label: { 
    fontSize: 16, 
    fontWeight: '600', 
    color: theme.text, 
    marginBottom: 12,
    letterSpacing: 0.3,
  },
  dropdown: {
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
  },
  dropdownText: {
    fontSize: 16,
    color: theme.text,
    fontWeight: '500',
  },
  dropdownArrow: {
    fontSize: 14,
    color: theme.accent,
    fontWeight: '600',
  },
  inputWrapper: {
    position: 'relative',
  },
  input: {
    backgroundColor: theme.card,
    color: theme.text,
    borderRadius: 16,
    padding: 16,
    paddingRight: 98,
    borderWidth: 1,
    borderColor: theme.border,
    fontSize: 16,
    fontWeight: '500',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
  },
  currencyPill: {
    position: 'absolute',
    right: 10,
    top: '50%',
    minWidth: 72,
    height: 42,
    marginTop: -21,
    borderRadius: 21,
    backgroundColor: theme.accent + '22',
    borderWidth: 1,
    borderColor: theme.accent + '66',
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  currencyPillText: {
    color: theme.accent,
    fontSize: 20,
    fontWeight: '900',
  },
  currencyPillCode: {
    color: theme.accent,
    fontSize: 11,
    fontWeight: '800',
  },
  dropdownDisabled: {
    opacity: 0.6,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  labelInline: {
    marginBottom: 0,
  },
  linkText: {
    color: theme.accent,
    fontSize: 13,
    fontWeight: '800',
  },
  chipRow: {
    gap: 8,
    paddingRight: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
  },
  chipSelected: {
    backgroundColor: theme.accent,
    borderColor: theme.accent,
  },
  chipText: {
    color: theme.text,
    fontSize: 14,
    fontWeight: '700',
    maxWidth: 140,
  },
  chipTextSelected: {
    color: theme.onAccent,
    fontWeight: '900',
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: theme.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 4,
  },
  segmentItem: {
    flex: 1,
    minHeight: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentItemActive: {
    backgroundColor: theme.accent,
  },
  segmentText: {
    color: theme.textSub,
    fontSize: 13,
    fontWeight: '800',
  },
  segmentTextActive: {
    color: theme.onAccent,
  },
  splitHint: {
    color: theme.textSub,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 18,
    marginTop: 8,
  },
  participantList: {
    marginTop: 12,
    backgroundColor: theme.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.border,
    overflow: 'hidden',
  },
  participantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
    gap: 10,
  },
  participantRowLast: {
    borderBottomWidth: 0,
  },
  participantToggle: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: theme.textSub,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxOn: {
    backgroundColor: theme.accent,
    borderColor: theme.accent,
  },
  participantName: {
    flex: 1,
    color: theme.text,
    fontSize: 15,
    fontWeight: '700',
  },
  participantNameOff: {
    color: theme.textDim,
  },
  valueInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.border,
    paddingHorizontal: 8,
    minWidth: 86,
  },
  valueInput: {
    flex: 1,
    color: theme.text,
    fontSize: 14,
    fontWeight: '700',
    paddingVertical: 8,
    textAlign: 'right',
  },
  valueSuffix: {
    color: theme.textSub,
    fontSize: 12,
    fontWeight: '800',
    marginLeft: 4,
  },
  participantShare: {
    minWidth: 84,
    textAlign: 'right',
    color: theme.accent,
    fontSize: 14,
    fontWeight: '800',
  },
  splitSummary: {
    color: theme.accent,
    fontSize: 13,
    fontWeight: '800',
    marginTop: 10,
  },
  splitSummaryError: {
    color: theme.amber,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  categoryDescriptionRow: {
    backgroundColor: theme.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.border,
    flexDirection: 'row',
    alignItems: 'stretch',
    minHeight: 92,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
    overflow: 'hidden',
  },
  categoryHalf: {
    flex: 0.3,
    minWidth: 0,
    paddingHorizontal: 12,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  categorySelectorIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: theme.accent + '22',
    borderWidth: 1,
    borderColor: theme.accent + '33',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  categorySelectorIconText: {
    color: theme.accent,
    fontSize: 20,
    fontWeight: '900',
  },
  categorySelectorCopy: {
    flex: 1,
    minWidth: 0,
  },
  categorySelectorText: {
    color: theme.text,
    fontSize: 15,
    fontWeight: '800',
  },
  categorySelectorPlaceholder: {
    color: theme.textDim,
  },
  categorySelectorSubtext: {
    color: theme.textSub,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 3,
  },
  categorySelectorArrow: {
    color: theme.accent,
    fontSize: 18,
    fontWeight: '900',
    marginLeft: 6,
  },
  categoryDivider: {
    width: 1,
    marginVertical: 14,
    backgroundColor: theme.border,
  },
  descriptionHalf: {
    flex: 0.7,
    minWidth: 0,
    color: theme.text,
    fontSize: 15,
    fontWeight: '600',
    paddingHorizontal: 14,
    paddingVertical: 14,
    lineHeight: 21,
  },
  buttonGlow: {
    marginTop: 36,
    marginBottom: 44,
    borderRadius: 26,
    shadowColor: '#00f29b',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.42,
    shadowRadius: 22,
    elevation: 12,
  },
  buttonPressable: {
    borderRadius: 26,
    overflow: 'hidden',
  },
  button: {
    minHeight: 78,
    borderRadius: 26,
    paddingVertical: 16,
    paddingLeft: 24,
    paddingRight: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.32)',
  },
  buttonCopy: {
    flex: 1,
    paddingRight: 14,
  },
  buttonText: { 
    color: '#fff', 
    fontSize: 21, 
    fontWeight: '900',
  },
  buttonSubtext: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 4,
  },
  buttonIconBubble: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(255,255,255,0.24)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.42)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  buttonIcon: {
    color: '#fff',
    fontSize: 32,
    fontWeight: '900',
    lineHeight: 34,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  modalBackdropPressable: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1,
  },
  modalContent: {
    backgroundColor: theme.card,
    borderRadius: 20,
    padding: 0,
    minWidth: 320,
    maxHeight: 500,
    width: '90%',
    maxWidth: 400,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 12,
    overflow: 'hidden',
    zIndex: 2,
  },
  categoryModalContent: {
    width: '94%',
    maxWidth: 430,
    maxHeight: 560,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 20,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
    backgroundColor: theme.accentDark || '#00a067',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#fff',
  },
  modalCloseButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalCloseText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '700',
  },
  modalScroll: {
    flex: 1,
  },
  modalEmptyState: {
    minHeight: 128,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  modalEmptyTitle: {
    color: theme.text,
    fontSize: 15,
    fontWeight: '800',
  },
  modalEmptySub: {
    color: theme.textSub,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 6,
    textAlign: 'center',
  },
  modalOption: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
    backgroundColor: theme.card,
  },
  modalOptionSelected: {
    backgroundColor: theme.accentBg || '#0d1f18',
  },
  modalOptionContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  modalOptionIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.accentGlow || 'rgba(0, 193, 124, 0.15)',
    borderWidth: 1,
    borderColor: theme.accent + '33',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
    overflow: 'hidden',
  },
  modalOptionImage: {
    width: '100%',
    height: '100%',
  },
  modalOptionTextContainer: {
    flex: 1,
  },
  modalOptionText: {
    fontSize: 16,
    color: theme.text,
    fontWeight: '600',
  },
  modalOptionTextSelected: {
    color: theme.accent,
    fontWeight: '700',
  },
  modalOptionSubtext: {
    fontSize: 13,
    color: theme.textDim,
    marginTop: 2,
  },
  modalOptionCheck: {
    fontSize: 18,
    color: theme.accent,
    fontWeight: '700',
    marginLeft: 8,
  },
  categoryPicker: {
    flexDirection: 'row',
    minHeight: 390,
  },
  categoryGroupList: {
    width: 138,
    backgroundColor: theme.surface,
    borderRightWidth: 1,
    borderRightColor: theme.border,
  },
  categoryGroupOption: {
    minHeight: 54,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
    justifyContent: 'center',
  },
  categoryGroupOptionSelected: {
    backgroundColor: theme.accentBg || '#0d1f18',
    borderRightWidth: 3,
    borderRightColor: theme.accent,
  },
  categoryGroupIcon: {
    width: 22,
    height: 22,
    marginBottom: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryGroupIconSelected: {
  },
  categoryGroupText: {
    color: theme.textSub,
    fontSize: 12,
    fontWeight: '800',
  },
  categoryGroupTextSelected: {
    color: theme.text,
  },
  categoryOptionList: {
    flex: 1,
    backgroundColor: theme.card,
  },
  categoryOptionTitle: {
    color: theme.textSub,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
    textTransform: 'uppercase',
  },
  categoryLeafOption: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  categoryLeafOptionSelected: {
    backgroundColor: theme.accentDim || 'rgba(0, 193, 124, 0.08)',
  },
  categoryLeafText: {
    color: theme.text,
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
  },
  categoryLeafTextSelected: {
    color: theme.accent,
  },
  successOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  successCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: theme.card,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 24,
    alignItems: 'center',
    shadowColor: theme.accent,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.24,
    shadowRadius: 20,
    elevation: 12,
  },
  successIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: theme.accent + '22',
    borderWidth: 1,
    borderColor: theme.accent + '66',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  successIconText: {
    color: theme.accent,
    fontSize: 34,
    fontWeight: '900',
  },
  successTitle: {
    color: theme.text,
    fontSize: 20,
    fontWeight: '900',
    textAlign: 'center',
  },
  successSub: {
    color: theme.textSub,
    fontSize: 14,
    fontWeight: '800',
    marginTop: 8,
    textAlign: 'center',
  },
  successGroup: {
    color: theme.accent,
    fontSize: 13,
    fontWeight: '800',
    marginTop: 5,
    textAlign: 'center',
  },
  successActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 22,
    width: '100%',
  },
  successSecondaryButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: 16,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successPrimaryButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: 16,
    backgroundColor: theme.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successSecondaryText: {
    color: theme.text,
    fontSize: 14,
    fontWeight: '900',
  },
  successPrimaryText: {
    color: theme.onAccent,
    fontSize: 14,
    fontWeight: '900',
  },
});
