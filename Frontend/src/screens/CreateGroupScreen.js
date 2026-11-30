import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, Alert
} from 'react-native';
import { theme } from '../theme.js';
import { SPLIT_API_URL } from '../api/config';
import { useAuth } from '../contexts/AuthContext';

const API = SPLIT_API_URL;

export default function CreateGroupScreen({ navigation }) {
  const { user } = useAuth();
  const [name, setName] = useState('');

  const createGroup = async () => {
    const userId = user?.id ?? user?.Id ?? user?.userId;
    if (!name.trim()) {
      Alert.alert('Hata', 'Grup adı girin');
      return;
    }
    if (!userId) {
      Alert.alert('Hata', 'Kullanıcı girişi gerekli');
      return;
    }
    try {
      const res = await fetch(`${API}/groups`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), createdById: userId }),
      });
      if (res.ok) {
        setName('');
        Alert.alert('Başarılı', 'Grup oluşturuldu');
        navigation.getParent()?.navigate('Main', { screen: 'Groups' });
      } else {
        Alert.alert('Hata', 'Grup oluşturulamadı');
      }
    } catch (e) {
      Alert.alert('Hata', 'Bağlantı hatası');
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Grup Adı</Text>
      <TextInput
        style={styles.input}
        placeholder="Yeni grup adı..."
        placeholderTextColor={theme.textDim}
        value={name}
        onChangeText={setName}
      />
      <TouchableOpacity style={styles.btn} onPress={createGroup}>
        <Text style={styles.btnText}>Oluştur</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.bg, padding: 20 },
  label: { color: theme.textSub, marginBottom: 8, fontWeight: '600' },
  input: {
    backgroundColor: theme.card,
    borderRadius: 12,
    padding: 14,
    color: theme.text,
    fontSize: 16,
    borderWidth: 1,
    borderColor: theme.border,
    marginBottom: 20,
  },
  btn: {
    backgroundColor: theme.accent,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
  },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
});
