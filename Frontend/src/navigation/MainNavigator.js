import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Feather } from '../components/PhosphorIcon';
import { theme } from '../theme.js';

import DashboardScreen from '../screens/DashboardScreen';
import GroupsScreen from '../screens/GroupsScreen';
import TransferScreen from '../screens/TransferScreen';
import ActivityScreen from '../screens/ActivityScreen';
import TransactionsScreen from '../screens/TransactionsScreen';
import GroupDetailScreen from '../screens/GroupDetailScreen';
import AddExpenseScreen from '../screens/AddExpenseScreen';
import AddFriendScreen from '../screens/AddFriendScreen';
import TransfersScreen from '../screens/TransfersScreen';
import BalancesScreen from '../screens/BalancesScreen';
import AccountScreen from '../screens/AccountScreen';
import SettingsScreen from '../screens/SettingsScreen';
import { apiFetch } from '../api/client';
import { useAuth } from '../contexts/AuthContext';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

function TabNavigator() {
  const { user } = useAuth();
  const [newGroupCount, setNewGroupCount] = useState(0);
  const [currentGroupIds, setCurrentGroupIds] = useState([]);
  const userId = user?.id ?? user?.Id ?? user?.userId;
  const seenGroupsKey = `seen_group_ids_${userId || 'guest'}`;

  const loadUserGroupIds = useCallback(async () => {
    if (!userId) {
      return [];
    }

    const groups = await apiFetch(`/api/Split/users/${userId}/groups`).catch(() => null);
    if (!groups) return null;
    return (Array.isArray(groups) ? groups : []).map((group) => String(group.id));
  }, [userId]);

  const fetchGroupsForBadge = useCallback(async () => {
    if (!userId) {
      setNewGroupCount(0);
      setCurrentGroupIds([]);
      return;
    }

    try {
      const groupIds = await loadUserGroupIds();
      if (!groupIds) return;

      setCurrentGroupIds(groupIds);

      const storedGroupIds = await AsyncStorage.getItem(seenGroupsKey);
      if (!storedGroupIds) {
        await AsyncStorage.setItem(seenGroupsKey, JSON.stringify(groupIds));
        setNewGroupCount(0);
        return;
      }

      const seenGroupIds = JSON.parse(storedGroupIds);
      const safeSeenGroupIds = Array.isArray(seenGroupIds) ? seenGroupIds.map(String) : [];
      setNewGroupCount(groupIds.filter((groupId) => !safeSeenGroupIds.includes(groupId)).length);
    } catch (error) {
      console.error('Groups badge fetch error:', error);
    }
  }, [loadUserGroupIds, seenGroupsKey, userId]);

  const markGroupsAsSeen = useCallback(async () => {
    if (!userId) return;

    try {
      const groupIds = await loadUserGroupIds();
      const nextGroupIds = groupIds || currentGroupIds;
      setCurrentGroupIds(nextGroupIds);
      await AsyncStorage.setItem(seenGroupsKey, JSON.stringify(nextGroupIds));
      setNewGroupCount(0);
    } catch (error) {
      console.error('Groups badge clear error:', error);
    }
  }, [currentGroupIds, loadUserGroupIds, seenGroupsKey, userId]);

  useEffect(() => {
    fetchGroupsForBadge();
    const intervalId = setInterval(fetchGroupsForBadge, 15000);

    return () => clearInterval(intervalId);
  }, [fetchGroupsForBadge]);

  const tabIcon = (name) => ({ color, focused }) => (
    <Feather name={name} size={22} color={color} weight={focused ? 'fill' : 'regular'} />
  );

  return (
    <SafeAreaView edges={['bottom']} style={tabStyles.safeArea}>
      <Tab.Navigator
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: theme.tabActive,
          tabBarInactiveTintColor: theme.tabInactive,
          tabBarStyle: tabStyles.tabBar,
          tabBarLabelStyle: tabStyles.tabLabel,
        }}
      >
        <Tab.Screen
          name="Dashboard"
          component={DashboardScreen}
          options={{ tabBarLabel: 'Ana Sayfa', tabBarIcon: tabIcon('home') }}
        />
        <Tab.Screen
          name="Groups"
          component={GroupsScreen}
          listeners={{
            focus: markGroupsAsSeen,
            tabPress: markGroupsAsSeen,
          }}
          options={{
            tabBarLabel: 'Gruplar',
            tabBarIcon: ({ color, focused }) => (
              <View style={tabStyles.iconWithBadge}>
                <Feather name="users" size={22} color={color} weight={focused ? 'fill' : 'regular'} />
                {newGroupCount > 0 && (
                  <View style={tabStyles.badge}>
                    <Text style={tabStyles.badgeText}>{newGroupCount > 9 ? '9+' : newGroupCount}</Text>
                  </View>
                )}
              </View>
            ),
          }}
        />
        {/* Kullanıcının ödediği harcamalar */}
        <Tab.Screen
          name="Transactions"
          component={TransactionsScreen}
          options={{ tabBarLabel: 'Harcamalar', tabBarIcon: tabIcon('file-text') }}
        />
        {/* Tüm gruplardaki geri ödeme geçmişi */}
        <Tab.Screen
          name="Transfer"
          component={TransferScreen}
          options={{ tabBarLabel: 'Ödemeler', tabBarIcon: tabIcon('repeat') }}
        />
        <Tab.Screen
          name="Activity"
          component={ActivityScreen}
          options={{ tabBarLabel: 'Analiz', tabBarIcon: tabIcon('bar-chart-2') }}
        />
      </Tab.Navigator>
    </SafeAreaView>
  );
}

const tabStyles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: theme.tabBg },
  tabBar: {
    backgroundColor: theme.tabBg,
    borderTopWidth: 1,
    borderTopColor: theme.border,
    height: 62,
    paddingTop: theme.space.xs,
    paddingBottom: theme.space.xs,
    paddingHorizontal: theme.space.sm,
  },
  tabLabel: { fontSize: theme.type.xs, fontWeight: theme.weight.medium },
  iconWithBadge: { width: 30, height: 24, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: -5,
    right: 0,
    minWidth: 17,
    height: 17,
    borderRadius: theme.radius.pill,
    paddingHorizontal: theme.space.xs,
    backgroundColor: theme.badge,
    borderWidth: 2,
    borderColor: theme.tabBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: theme.white, fontSize: theme.type.tiny, fontWeight: theme.weight.bold },
});

const MainNavigator = () => {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.bg } }}>
      <Stack.Screen
        name="Main"
        component={TabNavigator}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="GroupDetail"
        component={GroupDetailScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="AddExpense"
        component={AddExpenseScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Transfers"
        component={TransfersScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Balances"
        component={BalancesScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Account"
        component={AccountScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Settings"
        component={SettingsScreen}
        options={{ headerShown: false }}
      />
      {/* Eksik olan ekranı buraya ekledik */}
      <Stack.Screen
        name="AddFriend"
        component={AddFriendScreen}
        options={{ headerShown: false }}
      />
    </Stack.Navigator>
  );
};

export default MainNavigator;
