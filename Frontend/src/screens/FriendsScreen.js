import { useEffect, useState } from 'react';
import { View, Text, FlatList, StyleSheet, TouchableOpacity, TextInput, Alert } from 'react-native';
import { SPLIT_API_URL } from '../api/config';

const API = SPLIT_API_URL;

export default function FriendsScreen() {
  const [users, setUsers] = useState([]);
  const [newName, setNewName] = useState('');

  useEffect(() => { fetchUsers(); }, []);

  const fetchUsers = async () => {
    try {
      const res = await fetch(`${API}/users`);
      const data = await res.json();
      setUsers(data);
    } catch (e) { alert('Kullanıcılar yüklenemedi'); }
  };

  const addUser = async () => {
    if (!newName.trim()) return;
    try {
      await fetch(`${API}/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newName }),
      });
      setNewName('');
      fetchUsers();
    } catch (e) { alert('Kullanıcı eklenemedi'); }
  };

  return (
    <View style={styles.container}>
      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          placeholder="Yeni kullanıcı adı..."
          value={newName}
          onChangeText={setNewName}
        />
        <TouchableOpacity style={styles.button} onPress={addUser}>
          <Text style={styles.buttonText}>Ekle</Text>
        </TouchableOpacity>
      </View>
      <FlatList
        data={users}
        keyExtractor={(item) => item.id.toString()}
        renderItem={({ item }) => (
          <View style={styles.userCard}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{item.name[0].toUpperCase()}</Text>
            </View>
            <View>
              <Text style={styles.userName}>{item.name}</Text>
              {item.iban && <Text style={styles.iban}>IBAN: {item.iban}</Text>}
            </View>
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>Henüz kullanıcı yok</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5', padding: 16 },
  inputRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  input: {
    flex: 1, backgroundColor: '#fff', borderRadius: 8,
    padding: 12, borderWidth: 1, borderColor: '#ddd', fontSize: 15
  },
  button: {
    backgroundColor: '#2d6a4f', borderRadius: 8,
    paddingHorizontal: 16, justifyContent: 'center'
  },
  buttonText: { color: '#fff', fontWeight: '600' },
  userCard: {
    backgroundColor: '#fff', borderRadius: 10, padding: 14,
    marginBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 12,
    shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 4, elevation: 2
  },
  avatar: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: '#2d6a4f', alignItems: 'center', justifyContent: 'center'
  },
  avatarText: { color: '#fff', fontSize: 18, fontWeight: '700' },
  userName: { fontSize: 15, fontWeight: '600' },
  iban: { fontSize: 12, color: '#888', marginTop: 2 },
  empty: { textAlign: 'center', color: '#aaa', marginTop: 40 }
});
