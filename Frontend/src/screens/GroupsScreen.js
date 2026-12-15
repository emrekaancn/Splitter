import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  View, Text, TouchableOpacity, TextInput, StyleSheet,
  ScrollView, Alert, ActivityIndicator, RefreshControl, Modal, Image
} from 'react-native';
import { Feather, MaterialCommunityIcons } from '../components/PhosphorIcon';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import { theme } from '../theme.js';
import { apiFetch } from '../api/client';
import { GROUP_ICON_OPTIONS, GROUP_ICON_PREFIX, getGroupIconOption, getGroupPhotoUri } from '../constants/groupIcons';
import { CURRENCIES, DEFAULT_CURRENCY, getCurrency } from '../constants/currencies';

const GROUP_COLORS = [theme.accent, theme.mint, theme.accentDark, theme.amber, theme.red, theme.palette.sky];
const WHEEL_ITEM_HEIGHT = 44;
const WHEEL_VALUES_PADDING = WHEEL_ITEM_HEIGHT * 2;
const WHEEL_LOOP_COUNT = 5;
const WHEEL_MIDDLE_LOOP = Math.floor(WHEEL_LOOP_COUNT / 2);
const HOURS = Array.from({ length: 24 }, (_, index) => index);
const MINUTES = Array.from({ length: 60 }, (_, index) => index);
const LOOPED_HOURS = Array.from({ length: WHEEL_LOOP_COUNT }, () => HOURS).flat();
const LOOPED_MINUTES = Array.from({ length: WHEEL_LOOP_COUNT }, () => MINUTES).flat();

const padDatePart = (value) => String(value).padStart(2, '0');

const formatDateInput = (date) => (
  `${date.getFullYear()}-${padDatePart(date.getMonth() + 1)}-${padDatePart(date.getDate())}`
);

const formatDeadlineLabel = (value) => {
  if (!value) return 'Sınırsız';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sınırsız';
  return date.toLocaleDateString('tr-TR', { day: '2-digit', month: 'short', year: 'numeric' });
};

const parseDeadline = (dateText, timeText) => {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateText.trim());
  const timeMatch = /^(\d{1,2})[:.](\d{2})$/.exec(timeText.trim());

  if (!dateMatch || !timeMatch) return null;

  const [, yearText, monthText, dayText] = dateMatch;
  const [, hourText, minuteText] = timeMatch;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const date = new Date(year, month - 1, day, hour, minute);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day ||
    date.getHours() !== hour ||
    date.getMinutes() !== minute
  ) {
    return null;
  }

  return date;
};

const formatTimeValue = (hour, minute) => `${padDatePart(hour)}.${padDatePart(minute)}`;

const parseTimeParts = (timeText) => {
  const match = /^(\d{1,2})[:.](\d{2})$/.exec(timeText.trim());
  if (!match) return { hour: 23, minute: 59 };

  const hour = Math.min(Math.max(Number(match[1]), 0), 23);
  const minute = Math.min(Math.max(Number(match[2]), 0), 59);
  return { hour, minute };
};

const getCalendarCells = (monthDate) => {
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const leadingEmptyCells = (firstDay.getDay() + 6) % 7;
  const cells = [];

  for (let i = 0; i < leadingEmptyCells; i += 1) {
    cells.push(null);
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(new Date(year, month, day));
  }

  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  return cells;
};

const isSameDate = (firstDate, secondDate) => (
  firstDate &&
  secondDate &&
  firstDate.getFullYear() === secondDate.getFullYear() &&
  firstDate.getMonth() === secondDate.getMonth() &&
  firstDate.getDate() === secondDate.getDate()
);

const GroupTypeIcon = ({ option, size, color }) => {
  if (option.iconSet === 'MaterialCommunityIcons') {
    return <MaterialCommunityIcons name={option.icon} size={size} color={color} />;
  }

  return <Feather name={option.icon} size={size} color={color} />;
};

export default function GroupsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const hourWheelRef = useRef(null);
  const minuteWheelRef = useRef(null);
  const hourWheelOffsetRef = useRef((WHEEL_MIDDLE_LOOP * HOURS.length + 23) * WHEEL_ITEM_HEIGHT);
  const minuteWheelOffsetRef = useRef((WHEEL_MIDDLE_LOOP * MINUTES.length + 59) * WHEEL_ITEM_HEIGHT);
  const [groups, setGroups] = useState([]);
  const [newGroupName, setNewGroupName] = useState('');
  const [selectedGroupIconKey, setSelectedGroupIconKey] = useState('travel');
  const [currencyCode, setCurrencyCode] = useState(DEFAULT_CURRENCY);
  const [deadlineEnabled, setDeadlineEnabled] = useState(false);
  const [deadlineDate, setDeadlineDate] = useState(formatDateInput(new Date()));
  const [deadlineTime, setDeadlineTime] = useState('23.59');
  const [calendarVisible, setCalendarVisible] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(new Date());
  const [pendingCalendarDate, setPendingCalendarDate] = useState(null);
  const [timePickerVisible, setTimePickerVisible] = useState(false);
  const [pendingHour, setPendingHour] = useState(23);
  const [pendingMinute, setPendingMinute] = useState(59);
  const [creating, setCreating] = useState(false);
  const [deletingGroupId, setDeletingGroupId] = useState(null);
  const [groupToDelete, setGroupToDelete] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [focused, setFocused] = useState(false);

  useFocusEffect(useCallback(() => {
    fetchGroups();
  }, [user?.id]));

  useEffect(() => {
    if (!timePickerVisible) return;

    const timer = setTimeout(() => {
      hourWheelRef.current?.scrollTo({
        y: (WHEEL_MIDDLE_LOOP * HOURS.length + pendingHour) * WHEEL_ITEM_HEIGHT,
        animated: false,
      });
      minuteWheelRef.current?.scrollTo({
        y: (WHEEL_MIDDLE_LOOP * MINUTES.length + pendingMinute) * WHEEL_ITEM_HEIGHT,
        animated: false,
      });
    }, 40);

    return () => clearTimeout(timer);
  }, [timePickerVisible, pendingHour, pendingMinute]);

  const fetchGroups = async () => {
    const userId = user?.id ?? user?.Id ?? user?.userId;
    if (!userId) {
      setGroups([]);
      setRefreshing(false);
      return;
    }

    try {
      const data = await apiFetch(`/api/Split/users/${userId}/groups`);
      setGroups(Array.isArray(data) ? data : []);
    } catch (e) {
      Alert.alert('Hata', e.message || 'Gruplar yüklenemedi');
    } finally {
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchGroups();
  };

  const createGroup = async () => {
    const name = newGroupName.trim();
    const userId = user?.id ?? user?.Id ?? user?.userId;
    if (!name) {
      Alert.alert('Eksik bilgi', 'Grup adı girmen gerekiyor');
      return;
    }

    if (!userId) {
      Alert.alert('Hata', 'Kullanıcı girişi gerekli');
      return;
    }

    let deadlineAt = null;
    if (deadlineEnabled) {
      const parsedDeadline = parseDeadline(deadlineDate, deadlineTime);
      if (!parsedDeadline) {
        Alert.alert('Hatalı tarih', 'Bitiş tarihi için YYYY-AA-GG ve SS.DD biçiminde geçerli bir tarih gir.');
        return;
      }

      if (parsedDeadline <= new Date()) {
        Alert.alert('Hatalı tarih', 'Bitiş tarihi bugünden ileri bir zaman olmalı.');
        return;
      }

      deadlineAt = parsedDeadline.toISOString();
    }

    setCreating(true);
    try {
      await apiFetch('/api/Split/groups', {
        method: 'POST',
        body: {
          name,
          description: `${GROUP_ICON_PREFIX}${selectedGroupIconKey}`,
          currency: currencyCode,
          deadlineAt,
        },
        errorMessage: 'Grup oluşturulamadı',
      });

      setNewGroupName('');
      setDeadlineEnabled(false);
      setCurrencyCode(DEFAULT_CURRENCY);
      fetchGroups();
    } catch (e) {
      Alert.alert('Hata', e.message || 'Grup oluşturulamadı');
    } finally {
      setCreating(false);
    }
  };

  const deleteGroup = (groupId, groupName) => {
    if (!groupId) {
      Alert.alert('Hata', 'Grup ID bulunamadı');
      return;
    }

    setGroupToDelete({ id: groupId, name: groupName });
  };

  const confirmDeleteGroup = async () => {
    if (!groupToDelete?.id) return;

    setDeletingGroupId(groupToDelete.id);
    try {
      await apiFetch(`/api/Split/groups/${groupToDelete.id}`, {
        method: 'DELETE',
        errorMessage: 'Grup silinemedi',
      });

      setGroups(current => current.filter(group => (group.id ?? group.Id) !== groupToDelete.id));
      setGroupToDelete(null);
      fetchGroups();
    } catch (e) {
      console.log('Delete group error:', e);
      Alert.alert('Hata', e.message || 'Grup silinemedi');
    } finally {
      setDeletingGroupId(null);
    }
  };

  const openGroup = (group) => {
    navigation.navigate('GroupDetail', { groupId: group.id, groupName: group.name });
  };

  const setQuickDeadline = (days) => {
    const date = new Date();
    date.setDate(date.getDate() + days);
    setDeadlineEnabled(true);
    setDeadlineDate(formatDateInput(date));
    setDeadlineTime('23.59');
    setCalendarMonth(new Date(date.getFullYear(), date.getMonth(), 1));
  };

  const openDeadlineCalendar = () => {
    const selectedDate = parseDeadline(deadlineDate, deadlineTime) || new Date();
    setDeadlineEnabled(true);
    setCalendarMonth(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
    setPendingCalendarDate(selectedDate);
    setCalendarVisible(true);
  };

  const openTimePicker = () => {
    const { hour, minute } = parseTimeParts(deadlineTime);
    setPendingHour(hour);
    setPendingMinute(minute);
    hourWheelOffsetRef.current = (WHEEL_MIDDLE_LOOP * HOURS.length + hour) * WHEEL_ITEM_HEIGHT;
    minuteWheelOffsetRef.current = (WHEEL_MIDDLE_LOOP * MINUTES.length + minute) * WHEEL_ITEM_HEIGHT;
    setTimePickerVisible(true);
  };

  const changeCalendarMonth = (offset) => {
    setCalendarMonth(current => new Date(current.getFullYear(), current.getMonth() + offset, 1));
  };

  const selectCalendarDate = (date) => {
    if (!date) return;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (date < today) return;

    setPendingCalendarDate(date);
  };

  const confirmCalendarDate = () => {
    if (pendingCalendarDate) {
      setDeadlineDate(formatDateInput(pendingCalendarDate));
    }
    setCalendarVisible(false);
  };

  const getWheelOffset = (event) => (
    event.nativeEvent.contentOffset?.y ??
    event.nativeEvent.target?.scrollTop ??
    event.target?.scrollTop ??
    0
  );

  const readWheelValue = (offsetY, values) => {
    const rawIndex = Math.max(Math.round(offsetY / WHEEL_ITEM_HEIGHT), 0);
    return values[rawIndex % values.length];
  };

  const updateWheelValue = (event, values, setter, offsetRef) => {
    const offsetY = getWheelOffset(event);
    offsetRef.current = offsetY;
    setter(readWheelValue(offsetY, values));
  };

  const selectWheelValue = (event, values, setter, wheelRef, offsetRef) => {
    const eventOffset = getWheelOffset(event);
    const offsetY = eventOffset || offsetRef.current;
    const value = readWheelValue(offsetY, values);
    setter(value);

    const centeredIndex = WHEEL_MIDDLE_LOOP * values.length + value;
    const centeredOffset = centeredIndex * WHEEL_ITEM_HEIGHT;
    offsetRef.current = centeredOffset;

    setTimeout(() => {
      wheelRef.current?.scrollTo({
        y: centeredOffset,
        animated: true,
      });
    }, 0);
  };

  const confirmTimePicker = () => {
    setDeadlineTime(formatTimeValue(pendingHour, pendingMinute));
    setTimePickerVisible(false);
  };

  const selectedDeadlineDate = pendingCalendarDate || parseDeadline(deadlineDate, deadlineTime);
  const calendarCells = getCalendarCells(calendarMonth);
  const calendarMonthLabel = calendarMonth.toLocaleDateString('tr-TR', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 2 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>GRUPLAR</Text>
            <Text style={styles.title}>Gruplarım</Text>
          </View>
          <View style={styles.headerIcon}>
            <Feather name="users" size={22} color={theme.accent} />
          </View>
        </View>

        <LinearGradient
          colors={theme.gradients.hero}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.createPanel}
        >
          <View style={styles.createHeader}>
            <View style={styles.createCopy}>
              <Text style={styles.createTitle}>Yeni grup oluştur</Text>
              <Text style={styles.createSub}>Grup adını yaz, Oluştur'a bas</Text>
            </View>
          </View>

          <View style={styles.iconPickerBlock}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.iconPickerContent}
            >
              {GROUP_ICON_OPTIONS.map(option => {
                const selected = selectedGroupIconKey === option.key;
                return (
                  <TouchableOpacity
                    key={option.key}
                    style={[
                      styles.iconOption,
                      selected && [
                        styles.iconOptionSelected,
                        { backgroundColor: option.color + '22', borderColor: option.color + '88' }
                      ]
                    ]}
                    activeOpacity={0.8}
                    onPress={() => setSelectedGroupIconKey(option.key)}
                  >
                    <GroupTypeIcon
                      option={option}
                      size={19}
                      color={selected ? option.color : theme.textOnDark}
                    />
                    <Text style={[styles.iconOptionText, selected && styles.iconOptionTextSelected]}>
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          <View style={[styles.createInputWrap, focused && styles.createInputFocused]}>
            <TextInput
              style={styles.createInput}
              placeholder="Örn. İtalya tatili"
              placeholderTextColor={theme.textOnDarkDim}
              value={newGroupName}
              onChangeText={setNewGroupName}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onSubmitEditing={createGroup}
              returnKeyType="done"
            />
            <TouchableOpacity
              style={[styles.createButton, (!newGroupName.trim() || creating) && styles.createButtonDisabled]}
              onPress={createGroup}
              activeOpacity={0.82}
              disabled={!newGroupName.trim() || creating}
            >
              {creating ? (
                <ActivityIndicator size="small" color={theme.accentDeep} />
              ) : (
                <>
                  <Feather name="plus" size={17} color={theme.accentDeep} />
                  <Text style={styles.createButtonText}>Oluştur</Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          <View style={styles.deadlinePanel}>
            <Text style={styles.deadlineTitle}>Para birimi</Text>
            <Text style={styles.deadlineSub}>
              Gruptaki tüm harcamalar {getCurrency(currencyCode).label} ({currencyCode}) olarak tutulur
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.currencyChipRow}
            >
              {CURRENCIES.map(currency => {
                const selected = currency.code === currencyCode;
                return (
                  <TouchableOpacity
                    key={currency.code}
                    style={[styles.currencyChip, selected && styles.currencyChipSelected]}
                    activeOpacity={0.78}
                    onPress={() => setCurrencyCode(currency.code)}
                  >
                    <Text style={[styles.currencyChipText, selected && styles.currencyChipTextSelected]}>
                      {currency.symbol} {currency.code}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          <View style={styles.deadlinePanel}>
            <View style={styles.deadlineTopRow}>
              <View>
                <Text style={styles.deadlineTitle}>Bitiş tarihi</Text>
                <Text style={styles.deadlineSub}>
                  {deadlineEnabled ? 'Grup bu tarihe kadar aktif kalsın' : 'Bu grup süresiz açık kalsın'}
                </Text>
              </View>
              <View style={styles.deadlineToggle}>
                <TouchableOpacity
                  style={[styles.deadlineToggleOption, !deadlineEnabled && styles.deadlineToggleOptionActive]}
                  activeOpacity={0.78}
                  onPress={() => setDeadlineEnabled(false)}
                >
                  <Text style={[styles.deadlineToggleText, !deadlineEnabled && styles.deadlineToggleTextActive]}>
                    Sınırsız
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.deadlineToggleOption, deadlineEnabled && styles.deadlineToggleOptionActive]}
                  activeOpacity={0.78}
                  onPress={() => setDeadlineEnabled(true)}
                >
                  <Text style={[styles.deadlineToggleText, deadlineEnabled && styles.deadlineToggleTextActive]}>
                    Tarihli
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {deadlineEnabled && (
              <>
                <View style={styles.deadlineInputRow}>
                  <TouchableOpacity
                    style={styles.deadlineInputWrap}
                    activeOpacity={0.78}
                    onPress={openDeadlineCalendar}
                  >
                    <View style={styles.deadlineCalendarSlot}>
                      <Feather name="calendar" size={15} color={theme.onAccent} />
                    </View>
                    <TextInput
                      style={styles.deadlineInput}
                      value={deadlineDate}
                      onChangeText={setDeadlineDate}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={theme.textOnDarkDim}
                      keyboardType="numbers-and-punctuation"
                      pointerEvents="none"
                      editable={false}
                    />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.deadlineInputWrap, styles.deadlineTimeWrap]}
                    activeOpacity={0.78}
                    onPress={openTimePicker}
                  >
                    <View style={styles.deadlineTimeSlot}>
                      <Feather name="clock" size={15} color={theme.onAccent} />
                    </View>
                    <Text style={styles.deadlineTimeText}>{deadlineTime}</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.quickDeadlineRow}>
                  {[3, 7, 14].map(days => (
                    <TouchableOpacity
                      key={days}
                      style={styles.quickDeadlineChip}
                      activeOpacity={0.78}
                      onPress={() => setQuickDeadline(days)}
                    >
                      <Text style={styles.quickDeadlineText}>+{days} gün</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}
          </View>
        </LinearGradient>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Aktif gruplar</Text>
          <View style={styles.sectionCountBadge}>
            <Feather name="layers" size={15} color={theme.onAccent} />
            <Text style={styles.sectionCount}>{groups.length} grup</Text>
          </View>
        </View>

        {groups.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <Feather name="users" size={30} color={theme.accent} />
            </View>
            <Text style={styles.emptyTitle}>Henüz grup yok</Text>
            <Text style={styles.emptySub}>İlk grubunu üstteki alandan oluşturup harcamaları toplamaya başlayabilirsin.</Text>
          </View>
        ) : (
          <View style={styles.groupList}>
            {groups.map((group, index) => {
              const memberCount = group.members?.length ?? 0;
              const iconOption = getGroupIconOption(group);
              const accent = iconOption.color || GROUP_COLORS[index % GROUP_COLORS.length];
              const deadlineAt = group.deadlineAt || group.DeadlineAt;
              const groupPhotoUri = getGroupPhotoUri(group);
              const isExpired = Boolean(group.isExpired);

              return (
                <View
                  key={group.id.toString()}
                  style={[styles.groupCard, isExpired && styles.groupCardExpired]}
                >
                  <View style={[styles.groupAccent, { backgroundColor: accent }]} />
                  <TouchableOpacity
                    style={styles.groupMain}
                    activeOpacity={0.78}
                    onPress={() => openGroup(group)}
                  >
                    <View style={[styles.groupAvatar, { backgroundColor: accent + '22', borderColor: accent + '55' }]}>
                      {groupPhotoUri ? (
                        <Image source={{ uri: groupPhotoUri }} style={styles.groupAvatarImage} />
                      ) : (
                        <GroupTypeIcon option={iconOption} size={22} color={accent} />
                      )}
                    </View>

                    <View style={styles.groupInfo}>
                      <Text style={styles.groupName} numberOfLines={1}>{group.name}</Text>
                      <View style={styles.groupMetaRow}>
                        <Feather name="users" size={13} color={theme.textSub} />
                        <Text style={styles.groupMeta}>{memberCount} üye</Text>
                        <Text style={styles.groupMetaDot}>•</Text>
                        <Text style={styles.groupMeta}>{iconOption.label}</Text>
                      </View>
                      <View style={styles.groupDeadlineRow}>
                        <Feather
                          name={deadlineAt ? 'clock' : 'repeat'}
                          size={12}
                          color={isExpired ? theme.amber : deadlineAt ? accent : theme.textSub}
                        />
                        <Text style={[
                          styles.groupDeadline,
                          deadlineAt && { color: accent },
                          isExpired && styles.groupDeadlineExpired,
                        ]}>
                          {isExpired
                            ? `Süresi doldu · ${formatDeadlineLabel(deadlineAt)}`
                            : deadlineAt ? `${formatDeadlineLabel(deadlineAt)} son gün` : 'Süresiz'}
                        </Text>
                      </View>
                    </View>

                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.deleteButton}
                    activeOpacity={0.72}
                    disabled={deletingGroupId === group.id}
                    onPress={(event) => {
                      event?.stopPropagation?.();
                      deleteGroup(group.id, group.name);
                    }}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    {deletingGroupId === group.id ? (
                      <ActivityIndicator size="small" color={theme.red} />
                    ) : (
                      <Feather name="trash-2" size={18} color={theme.red} />
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.openButton}
                    activeOpacity={0.72}
                    onPress={() => openGroup(group)}
                    hitSlop={{ top: 10, bottom: 10, left: 8, right: 10 }}
                  >
                    <Feather name="chevron-right" size={18} color={theme.accent} />
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      <Modal
        visible={calendarVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setCalendarVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.calendarModal}>
            <View style={styles.calendarHeader}>
              <TouchableOpacity
                style={styles.calendarNavButton}
                activeOpacity={0.78}
                onPress={() => changeCalendarMonth(-1)}
              >
                <Feather name="chevron-left" size={20} color={theme.text} />
              </TouchableOpacity>
              <Text style={styles.calendarTitle}>{calendarMonthLabel}</Text>
              <TouchableOpacity
                style={styles.calendarNavButton}
                activeOpacity={0.78}
                onPress={() => changeCalendarMonth(1)}
              >
                <Feather name="chevron-right" size={20} color={theme.text} />
              </TouchableOpacity>
            </View>

            <View style={styles.calendarWeekRow}>
              {['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].map(day => (
                <Text key={day} style={styles.calendarWeekText}>{day}</Text>
              ))}
            </View>

            <View style={styles.calendarGrid}>
              {calendarCells.map((date, index) => {
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                const disabled = !date || date < today;
                const selected = date && isSameDate(date, selectedDeadlineDate);

                return (
                  <TouchableOpacity
                    key={`${date ? formatDateInput(date) : 'empty'}-${index}`}
                    style={[
                      styles.calendarDay,
                      !date && styles.calendarDayEmpty,
                      disabled && date && styles.calendarDayDisabled,
                      selected && styles.calendarDaySelected,
                    ]}
                    activeOpacity={date && !disabled ? 0.78 : 1}
                    disabled={!date || disabled}
                    onPress={() => selectCalendarDate(date)}
                  >
                    {date && (
                      <Text style={[
                        styles.calendarDayText,
                        disabled && styles.calendarDayTextDisabled,
                        selected && styles.calendarDayTextSelected,
                      ]}>
                        {date.getDate()}
                      </Text>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.calendarFooter}>
              <TouchableOpacity
                style={styles.calendarCancelButton}
                activeOpacity={0.78}
                onPress={() => setCalendarVisible(false)}
              >
                <Text style={styles.calendarFooterText}>Kapat</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.calendarDoneButton}
                activeOpacity={0.78}
                onPress={confirmCalendarDate}
              >
                <Text style={styles.calendarDoneText}>Tamam</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={timePickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setTimePickerVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.timePickerModal}>
            <View style={styles.timePickerHeader}>
              <Text style={styles.timePickerTitle}>Saat seç</Text>
              <Text style={styles.timePickerPreview}>
                {formatTimeValue(pendingHour, pendingMinute)}
              </Text>
            </View>

            <View style={styles.timeWheelWrap}>
              <View style={styles.timeWheelSelection} pointerEvents="none" />
              <ScrollView
                ref={hourWheelRef}
                style={styles.timeWheel}
                contentContainerStyle={styles.timeWheelContent}
                showsVerticalScrollIndicator={false}
                snapToInterval={WHEEL_ITEM_HEIGHT}
                decelerationRate="fast"
                scrollEventThrottle={16}
                contentOffset={{ x: 0, y: (WHEEL_MIDDLE_LOOP * HOURS.length + pendingHour) * WHEEL_ITEM_HEIGHT }}
                onScroll={(event) => updateWheelValue(event, HOURS, setPendingHour, hourWheelOffsetRef)}
                onScrollEndDrag={(event) => selectWheelValue(event, HOURS, setPendingHour, hourWheelRef, hourWheelOffsetRef)}
                onMomentumScrollEnd={(event) => selectWheelValue(event, HOURS, setPendingHour, hourWheelRef, hourWheelOffsetRef)}
              >
                {LOOPED_HOURS.map((hour, index) => {
                  const selected = hour === pendingHour;
                  return (
                    <TouchableOpacity
                      key={`hour-${index}-${hour}`}
                      style={styles.timeWheelItem}
                      activeOpacity={0.78}
                      onPress={() => {
                        setPendingHour(hour);
                        hourWheelOffsetRef.current = (WHEEL_MIDDLE_LOOP * HOURS.length + hour) * WHEEL_ITEM_HEIGHT;
                        hourWheelRef.current?.scrollTo({
                          y: (WHEEL_MIDDLE_LOOP * HOURS.length + hour) * WHEEL_ITEM_HEIGHT,
                          animated: true,
                        });
                      }}
                    >
                      <Text style={[styles.timeWheelText, selected && styles.timeWheelTextSelected]}>
                        {padDatePart(hour)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={styles.timeWheelSeparator}>:</Text>

              <ScrollView
                ref={minuteWheelRef}
                style={styles.timeWheel}
                contentContainerStyle={styles.timeWheelContent}
                showsVerticalScrollIndicator={false}
                snapToInterval={WHEEL_ITEM_HEIGHT}
                decelerationRate="fast"
                scrollEventThrottle={16}
                contentOffset={{ x: 0, y: (WHEEL_MIDDLE_LOOP * MINUTES.length + pendingMinute) * WHEEL_ITEM_HEIGHT }}
                onScroll={(event) => updateWheelValue(event, MINUTES, setPendingMinute, minuteWheelOffsetRef)}
                onScrollEndDrag={(event) => selectWheelValue(event, MINUTES, setPendingMinute, minuteWheelRef, minuteWheelOffsetRef)}
                onMomentumScrollEnd={(event) => selectWheelValue(event, MINUTES, setPendingMinute, minuteWheelRef, minuteWheelOffsetRef)}
              >
                {LOOPED_MINUTES.map((minute, index) => {
                  const selected = minute === pendingMinute;
                  return (
                    <TouchableOpacity
                      key={`minute-${index}-${minute}`}
                      style={styles.timeWheelItem}
                      activeOpacity={0.78}
                      onPress={() => {
                        setPendingMinute(minute);
                        minuteWheelOffsetRef.current = (WHEEL_MIDDLE_LOOP * MINUTES.length + minute) * WHEEL_ITEM_HEIGHT;
                        minuteWheelRef.current?.scrollTo({
                          y: (WHEEL_MIDDLE_LOOP * MINUTES.length + minute) * WHEEL_ITEM_HEIGHT,
                          animated: true,
                        });
                      }}
                    >
                      <Text style={[styles.timeWheelText, selected && styles.timeWheelTextSelected]}>
                        {padDatePart(minute)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            <View style={styles.timePickerFooter}>
              <TouchableOpacity
                style={styles.timeCancelButton}
                activeOpacity={0.78}
                onPress={() => setTimePickerVisible(false)}
              >
                <Text style={styles.timeCancelText}>Kapat</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.timeDoneButton}
                activeOpacity={0.78}
                onPress={confirmTimePicker}
              >
                <Text style={styles.timeDoneText}>Tamam</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={groupToDelete !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setGroupToDelete(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.deleteConfirmModal}>
            <View style={styles.deleteConfirmIcon}>
              <Feather name="trash-2" size={22} color={theme.red} />
            </View>
            <Text style={styles.deleteConfirmTitle}>Grubu sil?</Text>
            <Text style={styles.deleteConfirmText}>
              "{groupToDelete?.name || 'Bu grup'}" grubunu silmek istediğinizden emin misiniz?
            </Text>
            <View style={styles.deleteConfirmActions}>
              <TouchableOpacity
                style={styles.deleteCancelButton}
                activeOpacity={0.78}
                onPress={() => setGroupToDelete(null)}
                disabled={deletingGroupId !== null}
              >
                <Text style={styles.deleteCancelText}>İptal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.deleteAcceptButton}
                activeOpacity={0.78}
                onPress={confirmDeleteGroup}
                disabled={deletingGroupId !== null}
              >
                {deletingGroupId !== null ? (
                  <ActivityIndicator size="small" color={theme.white} />
                ) : (
                  <Text style={styles.deleteAcceptText}>Sil</Text>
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
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 18,
    paddingBottom: 34,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  eyebrow: {
    color: theme.accent,
    fontSize: theme.type.xs,
    fontWeight: theme.weight.bold,
    letterSpacing: 1.4,
  },
  title: {
    color: theme.text,
    fontSize: theme.type.h1,
    fontWeight: theme.weight.bold,
    marginTop: 3,
  },
  headerIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.accent + '18',
    borderWidth: 1,
    borderColor: theme.accent + '33',
    alignItems: 'center',
    justifyContent: 'center',
  },
  createPanel: {
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.glassLight,
    shadowColor: theme.accent,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.22,
    shadowRadius: 18,
    elevation: 10,
  },
  createHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  createCopy: {
    flex: 1,
  },
  createTitle: {
    color: theme.white,
    fontSize: theme.type.xl,
    fontWeight: theme.weight.bold,
  },
  createSub: {
    color: theme.textOnDarkDim,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.medium,
    marginTop: 3,
  },
  iconPickerBlock: {
    marginBottom: 10,
  },
  iconPickerContent: {
    gap: 8,
    paddingRight: 6,
  },
  iconOption: {
    minHeight: 46,
    borderRadius: 23,
    backgroundColor: theme.glass,
    borderWidth: 1,
    borderColor: theme.glassLight,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    gap: 7,
  },
  iconOptionSelected: {
    backgroundColor: theme.glassBorder,
  },
  iconOptionText: {
    color: theme.white,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.bold,
  },
  iconOptionTextSelected: {
    color: theme.white,
  },
  createInputWrap: {
    minHeight: 58,
    borderRadius: 18,
    backgroundColor: theme.glass,
    borderWidth: 1,
    borderColor: theme.glassLight,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 8,
  },
  createInputFocused: {
    borderColor: theme.glassLight,
    backgroundColor: theme.scrim,
  },
  createInput: {
    flex: 1,
    color: theme.white,
    fontSize: theme.type.lg,
    fontWeight: theme.weight.medium,
    paddingVertical: 12,
  },
  createButton: {
    minWidth: 94,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
  },
  createButtonDisabled: {
    opacity: 0.48,
  },
  createButtonText: {
    color: theme.accentDeep,
    fontSize: theme.type.md,
    fontWeight: theme.weight.bold,
  },
  deadlinePanel: {
    marginTop: 12,
    borderRadius: 18,
    backgroundColor: theme.glass,
    borderWidth: 1,
    borderColor: theme.glassBorder,
    padding: 12,
  },
  currencyChipRow: {
    gap: 8,
    paddingTop: 10,
    paddingRight: 4,
  },
  currencyChip: {
    minHeight: 34,
    borderRadius: 17,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.glass,
    borderWidth: 1,
    borderColor: theme.glassBorder,
  },
  currencyChipSelected: {
    backgroundColor: theme.text,
    borderColor: theme.text,
  },
  currencyChipText: {
    color: theme.textOnDark,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.bold,
  },
  currencyChipTextSelected: {
    color: theme.onAccent,
    fontWeight: theme.weight.bold,
  },
  deadlineTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  deadlineTitle: {
    color: theme.white,
    fontSize: theme.type.base,
    fontWeight: theme.weight.bold,
  },
  deadlineSub: {
    color: theme.textOnDarkDim,
    fontSize: theme.type.xs,
    fontWeight: theme.weight.medium,
    marginTop: 3,
  },
  deadlineToggle: {
    minHeight: 36,
    borderRadius: 18,
    backgroundColor: theme.glass,
    borderWidth: 1,
    borderColor: theme.glassBorder,
    flexDirection: 'row',
    padding: 3,
  },
  deadlineToggleOption: {
    minWidth: 72,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  deadlineToggleOptionActive: {
    backgroundColor: theme.white,
  },
  deadlineToggleText: {
    color: theme.textOnDarkDim,
    fontSize: theme.type.xs,
    fontWeight: theme.weight.bold,
  },
  deadlineToggleTextActive: {
    color: theme.accentDeep,
  },
  deadlineInputRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  deadlineInputWrap: {
    flex: 1,
    minHeight: 44,
    borderRadius: 15,
    backgroundColor: theme.glass,
    borderWidth: 1,
    borderColor: theme.glassBorder,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
  },
  deadlineCalendarSlot: {
    width: 30,
    height: 30,
    borderRadius: 12,
    backgroundColor: theme.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deadlineTimeSlot: {
    width: 30,
    height: 30,
    borderRadius: 12,
    backgroundColor: theme.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deadlineTimeWrap: {
    flex: 0.66,
  },
  deadlineInput: {
    flex: 1,
    color: theme.white,
    fontSize: theme.type.md,
    fontWeight: theme.weight.bold,
    paddingVertical: 9,
  },
  deadlineTimeText: {
    color: theme.white,
    fontSize: theme.type.base,
    fontWeight: theme.weight.bold,
  },
  quickDeadlineRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  quickDeadlineChip: {
    minHeight: 32,
    borderRadius: 16,
    backgroundColor: theme.glassBorder,
    borderWidth: 1,
    borderColor: theme.glassLight,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 11,
  },
  quickDeadlineText: {
    color: theme.white,
    fontSize: theme.type.xs,
    fontWeight: theme.weight.bold,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    marginBottom: 10,
  },
  sectionTitle: {
    color: theme.text,
    fontSize: theme.type.xl,
    fontWeight: theme.weight.bold,
  },
  sectionCountBadge: {
    minHeight: 38,
    borderRadius: 19,
    backgroundColor: theme.accent,
    borderWidth: 1,
    borderColor: theme.mint,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 13,
    shadowColor: theme.accent,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 5,
  },
  sectionCount: {
    color: theme.onAccent,
    fontSize: theme.type.base,
    fontWeight: theme.weight.bold,
  },
  groupList: {
    gap: 12,
  },
  groupCardExpired: {
    opacity: 0.72,
  },
  groupDeadlineExpired: {
    color: theme.amber,
  },
  groupCard: {
    minHeight: 78,
    backgroundColor: theme.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.border,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingLeft: 16,
    paddingRight: 10,
    overflow: 'hidden',
  },
  groupMain: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
  },
  groupAccent: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
  },
  groupAvatar: {
    width: 48,
    height: 48,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 13,
    overflow: 'hidden',
  },
  groupAvatarImage: {
    width: '100%',
    height: '100%',
  },
  groupAvatarText: {
    fontSize: theme.type.xxl,
    fontWeight: theme.weight.bold,
  },
  groupInfo: {
    flex: 1,
    minWidth: 0,
  },
  groupName: {
    color: theme.text,
    fontSize: theme.type.lg,
    fontWeight: theme.weight.bold,
  },
  groupMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    gap: 6,
  },
  groupMeta: {
    color: theme.textSub,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.medium,
  },
  groupMetaDot: {
    color: theme.textDim,
    fontSize: theme.type.sm,
    fontWeight: theme.weight.bold,
  },
  groupDeadlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 6,
  },
  groupDeadline: {
    color: theme.textSub,
    fontSize: theme.type.xs,
    fontWeight: theme.weight.bold,
  },
  deleteButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.redGlow,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
    zIndex: 3,
    elevation: 3,
  },
  openButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: theme.accent + '16',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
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
    fontSize: theme.type.xl,
    fontWeight: theme.weight.bold,
  },
  emptySub: {
    color: theme.textSub,
    fontSize: theme.type.md,
    fontWeight: theme.weight.medium,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 8,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: theme.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  calendarModal: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 24,
    backgroundColor: theme.modal,
    borderWidth: 1,
    borderColor: theme.borderStrong,
    padding: 16,
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  calendarNavButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarTitle: {
    color: theme.text,
    fontSize: theme.type.lg,
    fontWeight: theme.weight.bold,
    textTransform: 'capitalize',
  },
  calendarWeekRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  calendarWeekText: {
    flex: 1,
    color: theme.textSub,
    fontSize: theme.type.xs,
    fontWeight: theme.weight.bold,
    textAlign: 'center',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calendarDay: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    marginVertical: 2,
  },
  calendarDayEmpty: {
    opacity: 0,
  },
  calendarDayDisabled: {
    opacity: 0.28,
  },
  calendarDaySelected: {
    backgroundColor: theme.accent,
  },
  calendarDayText: {
    color: theme.text,
    fontSize: theme.type.base,
    fontWeight: theme.weight.bold,
  },
  calendarDayTextDisabled: {
    color: theme.textDim,
  },
  calendarDayTextSelected: {
    color: theme.onAccent,
  },
  calendarFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 12,
  },
  calendarCancelButton: {
    minHeight: 40,
    borderRadius: 16,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  calendarDoneButton: {
    minHeight: 40,
    borderRadius: 16,
    backgroundColor: theme.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  calendarFooterText: {
    color: theme.text,
    fontSize: theme.type.md,
    fontWeight: theme.weight.bold,
  },
  calendarDoneText: {
    color: theme.onAccent,
    fontSize: theme.type.md,
    fontWeight: theme.weight.bold,
  },
  timePickerModal: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 26,
    backgroundColor: theme.modal,
    borderWidth: 1,
    borderColor: theme.borderStrong,
    padding: 16,
  },
  timePickerHeader: {
    alignItems: 'center',
    marginBottom: 12,
  },
  timePickerTitle: {
    color: theme.text,
    fontSize: theme.type.xl,
    fontWeight: theme.weight.bold,
  },
  timePickerPreview: {
    color: theme.accent,
    fontSize: theme.type.h1,
    fontWeight: theme.weight.bold,
    marginTop: 6,
  },
  timeWheelWrap: {
    height: WHEEL_ITEM_HEIGHT * 5,
    borderRadius: 22,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  timeWheelSelection: {
    position: 'absolute',
    left: 18,
    right: 18,
    top: WHEEL_ITEM_HEIGHT * 2,
    height: WHEEL_ITEM_HEIGHT,
    borderRadius: 16,
    backgroundColor: theme.accent + '20',
    borderWidth: 1,
    borderColor: theme.accent + '44',
  },
  timeWheel: {
    width: 86,
    height: WHEEL_ITEM_HEIGHT * 5,
  },
  timeWheelContent: {
    paddingVertical: WHEEL_VALUES_PADDING,
  },
  timeWheelItem: {
    height: WHEEL_ITEM_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeWheelText: {
    color: theme.textSub,
    fontSize: theme.type.h2,
    fontWeight: theme.weight.bold,
  },
  timeWheelTextSelected: {
    color: theme.white,
    fontSize: theme.type.h1,
    fontWeight: theme.weight.bold,
  },
  timeWheelSeparator: {
    color: theme.accent,
    fontSize: theme.type.h1,
    fontWeight: theme.weight.bold,
    marginHorizontal: 4,
  },
  timePickerFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 14,
  },
  timeCancelButton: {
    minHeight: 42,
    borderRadius: 16,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  timeCancelText: {
    color: theme.text,
    fontSize: theme.type.md,
    fontWeight: theme.weight.bold,
  },
  timeDoneButton: {
    minHeight: 42,
    borderRadius: 16,
    backgroundColor: theme.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  timeDoneText: {
    color: theme.onAccent,
    fontSize: theme.type.md,
    fontWeight: theme.weight.bold,
  },
  deleteConfirmModal: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 24,
    backgroundColor: theme.modal,
    borderWidth: 1,
    borderColor: theme.borderStrong,
    padding: 20,
    alignItems: 'center',
  },
  deleteConfirmIcon: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: theme.redGlow,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  deleteConfirmTitle: {
    color: theme.text,
    fontSize: theme.type.xl,
    fontWeight: theme.weight.bold,
  },
  deleteConfirmText: {
    color: theme.textSub,
    fontSize: theme.type.md,
    fontWeight: theme.weight.medium,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 8,
  },
  deleteConfirmActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
    width: '100%',
  },
  deleteCancelButton: {
    flex: 1,
    minHeight: 46,
    borderRadius: 16,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteCancelText: {
    color: theme.text,
    fontSize: theme.type.base,
    fontWeight: theme.weight.bold,
  },
  deleteAcceptButton: {
    flex: 1,
    minHeight: 46,
    borderRadius: 16,
    backgroundColor: theme.dangerDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteAcceptText: {
    color: theme.white,
    fontSize: theme.type.base,
    fontWeight: theme.weight.bold,
  },
});
