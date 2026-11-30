import { useEffect, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, Image,
  StyleSheet, Alert, ScrollView, Modal, Pressable
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather, MaterialCommunityIcons } from '../components/PhosphorIcon';
import SpringPressable from '../components/SpringPressable';
import { theme } from '../theme.js';
import { useAuth } from '../contexts/AuthContext';
import { API_BASE_URL, SPLIT_API_URL } from '../api/config';

const API = SPLIT_API_URL;
const DEFAULT_CURRENCY_STORAGE_KEY = 'defaultExpenseCurrency';
const GROUP_ICON_PREFIX = 'group-icon:';
const GROUP_ICON_OPTIONS = [
  { key: 'travel', label: 'Seyahat', icon: 'airplane', iconSet: 'MaterialCommunityIcons', color: '#5cc8ff' },
  { key: 'home', label: 'Ev', icon: 'home', color: '#ffb347' },
  { key: 'work', label: 'İş', icon: 'briefcase', color: '#8f9bff' },
  { key: 'friends', label: 'Arkadaş', icon: 'users', color: '#00c17c' },
  { key: 'couple', label: 'Partner', icon: 'heart', color: '#ff5c87' },
  { key: 'school', label: 'Okul', icon: 'book-open', color: '#c78cff' },
  { key: 'shopping', label: 'Alışveriş', icon: 'shopping-bag', color: '#ff8f5c' },
  { key: 'event', label: 'Etkinlik', icon: 'music', color: '#ffd166' },
  { key: 'other', label: 'Other', icon: 'circle', color: '#b8b8b8' },
];
const CURRENCIES = [
  { code: 'AUD', label: 'Avustralya Doları', symbol: 'A$' },
  { code: 'BRL', label: 'Brezilya Reali', symbol: 'R$' },
  { code: 'CAD', label: 'Kanada Doları', symbol: 'C$' },
  { code: 'CHF', label: 'İsviçre Frangı', symbol: 'CHF' },
  { code: 'CNY', label: 'Çin Yuanı', symbol: '¥' },
  { code: 'EUR', label: 'Euro', symbol: '€' },
  { code: 'GBP', label: 'İngiliz Sterlini', symbol: '£' },
  { code: 'HKD', label: 'Hong Kong Doları', symbol: 'HK$' },
  { code: 'INR', label: 'Hindistan Rupisi', symbol: '₹' },
  { code: 'JPY', label: 'Japon Yeni', symbol: '¥' },
  { code: 'KRW', label: 'Güney Kore Wonu', symbol: '₩' },
  { code: 'MXN', label: 'Meksika Pesosu', symbol: 'MX$' },
  { code: 'NOK', label: 'Norveç Kronu', symbol: 'kr' },
  { code: 'NZD', label: 'Yeni Zelanda Doları', symbol: 'NZ$' },
  { code: 'PLN', label: 'Polonya Zlotisi', symbol: 'zł' },
  { code: 'SAR', label: 'Suudi Arabistan Riyali', symbol: '﷼' },
  { code: 'SEK', label: 'İsveç Kronu', symbol: 'kr' },
  { code: 'SGD', label: 'Singapur Doları', symbol: 'S$' },
  { code: 'TRY', label: 'Türk Lirası', symbol: '₺', shortLabel: 'TL' },
  { code: 'USD', label: 'Amerikan Doları', symbol: '$' },
];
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

const getGroupIconOption = (group) => {
  const description = group?.description || group?.Description || '';
  if (description.startsWith(GROUP_ICON_PREFIX)) {
    const key = description.replace(GROUP_ICON_PREFIX, '');
    return GROUP_ICON_OPTIONS.find(option => option.key === key) || GROUP_ICON_OPTIONS[3];
  }

  const name = (group?.name || '').toLocaleLowerCase('tr-TR');
  if (/(tatil|seyahat|gezi|trip|travel|uçak|otel|italya)/.test(name)) return GROUP_ICON_OPTIONS[0];
  if (/(ev|home|kira|apartman|oda)/.test(name)) return GROUP_ICON_OPTIONS[1];
  if (/(iş|work|ofis|office|şirket|ekip)/.test(name)) return GROUP_ICON_OPTIONS[2];
  if (/(okul|school|ders|kurs)/.test(name)) return GROUP_ICON_OPTIONS.find(option => option.key === 'school');
  return GROUP_ICON_OPTIONS[3];
};

const getGroupPhotoUri = (group) => {
  const photoUrl = group?.photoUrl || group?.PhotoUrl;
  if (!photoUrl) return null;
  return photoUrl.startsWith('http') ? photoUrl : `${API_BASE_URL}${photoUrl}`;
};

export default function AddExpenseScreen({ route, navigation }) {
  const { user } = useAuth();
  const initialGroupId = route.params?.groupId;
  const [groups, setGroups] = useState([]);
  const [selectedGroupId, setSelectedGroupId] = useState(initialGroupId ?? null);
  const [showGroupDropdown, setShowGroupDropdown] = useState(false);
  const [showCurrencyDropdown, setShowCurrencyDropdown] = useState(false);
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);
  const [selectedCategoryGroupKey, setSelectedCategoryGroupKey] = useState(CATEGORY_GROUPS[0].key);
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [categoryGroupKey, setCategoryGroupKey] = useState(null);
  const [currencyCode, setCurrencyCode] = useState('TRY');
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [successExpense, setSuccessExpense] = useState(null);
  const selectedCurrency = CURRENCIES.find(currency => currency.code === currencyCode) || CURRENCIES.find(currency => currency.code === 'TRY');
  const selectedGroup = groups.find(group => group.id === selectedGroupId);
  const selectedCategoryGroup = CATEGORY_GROUPS.find(group => group.key === selectedCategoryGroupKey) || CATEGORY_GROUPS[0];
  const committedCategoryGroup = CATEGORY_GROUPS.find(group => group.key === categoryGroupKey);
  const selectedCategoryLabel = category || 'Kategori seçin';

  useEffect(() => {
    fetchGroups();
    loadDefaultCurrency();
  }, [user?.id]);

  const loadDefaultCurrency = async () => {
    try {
      const storedCurrency = await AsyncStorage.getItem(DEFAULT_CURRENCY_STORAGE_KEY);
      if (storedCurrency && CURRENCIES.some(currency => currency.code === storedCurrency)) {
        setCurrencyCode(storedCurrency);
      }
    } catch (_) {}
  };

  const fetchGroups = async () => {
    const userId = user?.id ?? user?.Id ?? user?.userId;
    if (!userId) {
      setGroups([]);
      setSelectedGroupId(null);
      return;
    }

    try {
      const res = await fetch(`${API}/users/${userId}/groups`);
      const data = await res.json();
      const groupList = Array.isArray(data) ? data : [];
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
      Alert.alert('Hata', 'Gruplar yüklenemedi');
    }
  };

  const selectGroup = (groupId) => {
    setSelectedGroupId(groupId);
    setShowGroupDropdown(false);
  };

  const selectCurrency = async (nextCurrencyCode) => {
    setCurrencyCode(nextCurrencyCode);
    setShowCurrencyDropdown(false);

    try {
      await AsyncStorage.setItem(DEFAULT_CURRENCY_STORAGE_KEY, nextCurrencyCode);
    } catch (_) {}
  };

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

  const addExpense = async () => {
    if (!selectedGroupId) {
      Alert.alert('Hata', 'Geçersiz grup');
      return;
    }

    if (!amount || !category.trim()) {
      Alert.alert('Eksik bilgi', 'Grup, kategori ve tutar girilmeli');
      return;
    }
    try {
      const res = await fetch(`${API}/groups/${selectedGroupId}/expenses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: parseFloat(amount.replace(',', '.')),
          currency: currencyCode,
          category: category.trim(),
          description: description.trim() || null,
          userId: user?.id ?? user?.Id ?? user?.userId,
        }),
      });
      if (res.ok) {
        setSuccessExpense({
          amount,
          currencySymbol: selectedCurrency?.symbol,
          category,
          groupId: selectedGroupId,
          groupName: selectedGroup?.name || 'Grup',
        });
        setShowSuccessModal(true);
      } else {
        Alert.alert('Hata', 'Harcama eklenemedi');
      }
    } catch (e) {
      Alert.alert('Hata', 'Sunucuya bağlanılamadı');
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
        <Text style={styles.title}>Harcama Ekle</Text>
        <Text style={styles.subtitle}>Grubunuza yeni bir harcama ekleyin</Text>
      </View>

      <View style={styles.form}>
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Hangi gruba eklenecek?</Text>
          <TouchableOpacity
            style={styles.dropdown}
            onPress={() => setShowGroupDropdown(true)}
          >
            <Text style={styles.dropdownText}>
              {selectedGroupId ? groups.find(g => g.id === selectedGroupId)?.name || 'Grup seçin' : 'Grup seçin'}
            </Text>
            <Text style={styles.dropdownArrow}>▼</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Tutar</Text>
          <View style={styles.inputWrapper}>
            <TextInput
              style={styles.input}
              placeholder="0.00"
              placeholderTextColor={theme.textDim}
              keyboardType="decimal-pad"
              value={amount}
              onChangeText={setAmount}
            />
            <TouchableOpacity
              style={styles.currencyPill}
              activeOpacity={0.78}
              onPress={() => setShowCurrencyDropdown(true)}
            >
              <Text style={styles.currencyPillText}>
                {selectedCurrency?.symbol}
              </Text>
              <Text style={styles.currencyPillArrow}>⌄</Text>
            </TouchableOpacity>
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

        <View style={styles.buttonGlow}>
          <SpringPressable
            style={styles.buttonPressable}
            onPress={addExpense}
          >
            <LinearGradient
              colors={['#07442aff', '#00d98a', '#00a86b']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.button}
            >
              <View style={styles.buttonCopy}>
                <Text style={styles.buttonText}>Harcamayı Ekle</Text>
                <Text style={styles.buttonSubtext}>Gruba hemen yansıt</Text>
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
        visible={showCurrencyDropdown}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowCurrencyDropdown(false)}
      >
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdropPressable} onPress={() => setShowCurrencyDropdown(false)} />
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Para Birimi Seç</Text>
              <TouchableOpacity
                style={styles.modalCloseButton}
                onPress={() => setShowCurrencyDropdown(false)}
              >
                <Text style={styles.modalCloseText}>×</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalScroll} nestedScrollEnabled>
              {CURRENCIES.map(currency => (
                <TouchableOpacity
                  key={currency.code}
                  style={[
                    styles.modalOption,
                    currencyCode === currency.code && styles.modalOptionSelected
                  ]}
                  onPress={() => selectCurrency(currency.code)}
                >
                  <View style={styles.modalOptionContent}>
                    <View style={styles.currencySymbol}>
                      <Text style={styles.currencySymbolText}>{currency.symbol}</Text>
                    </View>
                    <View style={styles.modalOptionTextContainer}>
                      <Text style={[
                        styles.modalOptionText,
                        currencyCode === currency.code && styles.modalOptionTextSelected
                      ]}>{currency.code}</Text>
                      <Text style={styles.modalOptionSubtext}>{currency.label}</Text>
                    </View>
                    {currencyCode === currency.code && (
                      <Text style={styles.modalOptionCheck}>✓</Text>
                    )}
                  </View>
                </TouchableOpacity>
              ))}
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
            <Text style={styles.successTitle}>Harcama başarıyla eklendi</Text>
            <Text style={styles.successSub}>
              {successExpense?.category} • {successExpense?.currencySymbol}{successExpense?.amount}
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
  currencyPillArrow: {
    color: theme.accent,
    fontSize: 17,
    fontWeight: '800',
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
  currencySymbol: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: theme.accentGlow || 'rgba(0, 193, 124, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
    borderWidth: 1,
    borderColor: theme.accent + '33',
  },
  currencySymbolText: {
    fontSize: 16,
    color: theme.accent,
    fontWeight: '900',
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
    color: '#063826',
    fontSize: 14,
    fontWeight: '900',
  },
});
