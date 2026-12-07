import React, { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Feather } from '../components/PhosphorIcon';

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

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: '#111111' }}>
      <Tab.Navigator
     screenOptions={{
  headerShown: false,
  tabBarActiveTintColor: '#00c17c',
  tabBarInactiveTintColor: '#444444',
  tabBarStyle: {
    backgroundColor: '#111111',
    borderTopWidth: 1,
    borderTopColor: '#2a2a2a',
    paddingBottom: 4,
    paddingTop: 4,
    height: 60,
    paddingHorizontal: 8,
  },
  tabBarLabelStyle: {
    fontSize: 10,
    fontWeight: '600',
  },
}}
    >
      <Tab.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{
          headerShown: false,
          tabBarLabel: 'Dashboard',
          tabBarIcon: ({ color, focused }) => <Feather name="grid" size={20} color={color} weight={focused ? 'fill' : 'regular'} />,
        }}
      />
      <Tab.Screen
        name="Transfer"
        component={TransferScreen}
        options={{
          tabBarLabel: 'Transfer',
          tabBarIcon: ({ color, focused }) => <Feather name="repeat" size={20} color={color} weight={focused ? 'fill' : 'regular'} />,
        }}
      />
      <Tab.Screen
        name="Activity"
        component={ActivityScreen}
        options={{
          tabBarLabel: 'Activity',
          tabBarIcon: ({ color, focused }) => <Feather name="bar-chart-2" size={20} color={color} weight={focused ? 'fill' : 'regular'} />,
        }}
      />
      <Tab.Screen
        name="Transactions"
        component={TransactionsScreen}
        options={{
          tabBarLabel: 'Transactions',
          tabBarIcon: ({ color, focused }) => <Feather name="file-text" size={20} color={color} weight={focused ? 'fill' : 'regular'} />,
        }}
      />
      <Tab.Screen
        name="Groups"
        component={GroupsScreen}
        listeners={{
          focus: markGroupsAsSeen,
          tabPress: markGroupsAsSeen,
        }}
        options={{
          tabBarLabel: 'Groups',
          tabBarIcon: ({ color, focused }) => (
            <View style={{ width: 30, height: 24, alignItems: 'center', justifyContent: 'center' }}>
              <Feather name="users" size={20} color={color} weight={focused ? 'fill' : 'regular'} />
              {newGroupCount > 0 && (
                <View
                  style={{
                    position: 'absolute',
                    top: -5,
                    right: 1,
                    minWidth: 17,
                    height: 17,
                    borderRadius: 9,
                    paddingHorizontal: 4,
                    backgroundColor: '#d7263d',
                    borderWidth: 2,
                    borderColor: '#111111',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ color: '#ffffff', fontSize: 8, fontWeight: '900', lineHeight: 10 }}>
                    {newGroupCount > 9 ? '9+' : newGroupCount}
                  </Text>
                </View>
              )}
            </View>
          ),
        }}
      />
    </Tab.Navigator>
    </SafeAreaView>
  );
}

const MainNavigator = () => {
  return (
    <Stack.Navigator>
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
