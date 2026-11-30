import { useEffect, useState } from 'react';
import {
  View, Text, FlatList, TouchableOpacity,
  TextInput, StyleSheet
} from 'react-native';
import { SPLIT_API_URL } from '../api/config';
import { useAuth } from '../contexts/AuthContext';

const API = SPLIT_API_URL;

export default function HomeScreen({ navigation }) {
  const { user } = useAuth();
  const [groups, setGroups] = useState([]);
  const [newGroupName, setNewGroupName] = useState('');

  useEffect(() => {
    fetchGroups();
  }, [user?.id]);

  const fetchGroups = async () => {
    const userId = user?.id ?? user?.Id ?? user?.userId;
    if (!userId) {
      setGroups([]);
      return;
    }

    try {
      const res = await fetch(`${API}/users/${userId}/groups`);
      const data = await res.json();
      setGroups(data);
    } catch (e) {
      alert('Gruplar yüklenemedi');
    }
  };

  const createGroup = async () => {
    if (!newGroupName.trim()) return;
    const userId = user?.id ?? user?.Id ?? user?.userId;
    if (!userId) return;

    try {
      await fetch(`${API}/groups`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newGroupName, createdById: userId }),
      });
      setNewGroupName('');
      fetchGroups();
    } catch (e) {
      alert('Grup oluşturulamadı');
    }
  };

  const deleteGroup = async (groupId, groupName) => {
    const confirmed = window.confirm(`"${groupName}" grubunu silmek istediğine emin misin?`);
    if (!confirmed) return;

    try {
      await fetch(`${API}/groups/${groupId}`, {
        method: 'DELETE',
      });
      fetchGroups();
    } catch (e) {
      alert('Grup silinemedi');
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          placeholder="Yeni grup adı..."
          value={newGroupName}
          onChangeText={setNewGroupName}
        />
        <TouchableOpacity style={styles.button} onPress={createGroup}>
          <Text style={styles.buttonText}>Oluştur</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={groups}
        keyExtractor={(item) => item.id.toString()}
        renderItem={({ item }) => (
          <View style={styles.groupCard}>
            <TouchableOpacity
              style={styles.groupInfo}
              onPress={() => navigation.navigate('GroupDetail', { groupId: item.id, groupName: item.name })}
            >
              <Text style={styles.groupName}>{item.name}</Text>
              <Text style={styles.memberCount}>{item.members?.length ?? 0} üye</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.deleteButton}
              onPress={() => deleteGroup(item.id, item.name)}
            >
              <Text style={styles.deleteText}>Sil</Text>
            </TouchableOpacity>
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>Henüz grup yok</Text>}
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
  groupCard: {
    backgroundColor: '#fff', borderRadius: 10, padding: 16,
    marginBottom: 10, flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 4, elevation: 2
  },
  groupInfo: { flex: 1 },
  groupName: { fontSize: 16, fontWeight: '600' },
  memberCount: { fontSize: 13, color: '#888', marginTop: 2 },
  deleteButton: {
    backgroundColor: '#fff0f0', borderRadius: 6,
    paddingHorizontal: 10, paddingVertical: 6,
    borderWidth: 1, borderColor: '#ffcccc'
  },
  deleteText: { color: '#c0392b', fontSize: 12, fontWeight: '600' },
  empty: { textAlign: 'center', color: '#aaa', marginTop: 40 }
});
