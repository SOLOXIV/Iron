import React, { useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { useConnections } from '../hooks/useConnections';
import { useSendConnectionRequest } from '../hooks/useConnections';
import { Input, Card, Button } from '../components';
import { useDebounce } from '../hooks/useDebounce';
import { useQuery } from '@tanstack/react-query';
import { useToast } from '../context/ToastContext';
import { sendConnectionRequestNotification } from '../lib/notifications';
import { colors, typography } from '../theme';

interface SearchResult {
  id: string;
  first_name: string;
  last_name: string;
  username: string;
}

export function AddPeopleScreen() {
  const navigation = useNavigation();
  const { userId, profile } = useAuth();
  const { show } = useToast();
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query.trim().toLowerCase(), 400);

  const { data: connections = [] } = useConnections(userId);
  const sendRequest = useSendConnectionRequest();

  const { data: results = [], isLoading } = useQuery({
    queryKey: ['search-profiles', debouncedQuery],
    queryFn: async (): Promise<SearchResult[]> => {
      if (debouncedQuery.length < 2) return [];
      const { data, error } = await supabase
        .from('profiles')
        .select('id, first_name, last_name, username')
        .ilike('username', `%${debouncedQuery}%`)
        .neq('id', userId)
        .limit(20);
      if (error) throw error;
      return data ?? [];
    },
    enabled: debouncedQuery.length >= 2,
  });

  const connectionStatus = (profileId: string) => {
    const c = connections.find(
      (x) => (x.requester_id === userId && x.recipient_id === profileId) || (x.recipient_id === userId && x.requester_id === profileId)
    );
    if (!c) return null;
    if (c.status === 'accepted') return 'connected';
    if (c.requester_id === userId) return 'pending_sent';
    return 'pending_incoming';
  };

  const handleSendRequest = async (recipientId: string) => {
    if (!userId) return;
    try {
      await sendRequest.mutateAsync({ recipientId, requesterId: userId });
      const requesterName = profile ? `${profile.first_name} ${profile.last_name}` : 'Someone';
      await sendConnectionRequestNotification({ recipientUserId: recipientId, requesterName });
      show('Request sent', 'success');
    } catch (e) {
      show('Could not send request', 'error');
    }
  };

  return (
    <View style={styles.container}>
      <Input
        placeholder="Search by username"
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
        autoCorrect={false}
        containerStyle={styles.search}
      />
      {debouncedQuery.length < 2 ? (
        <Text style={styles.hint}>Type at least 2 characters to search</Text>
      ) : isLoading ? (
        <Text style={styles.hint}>Searching…</Text>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => {
            const status = connectionStatus(item.id);
            return (
              <Card style={styles.row}>
                <View style={styles.rowText}>
                  <Text style={styles.name}>{item.first_name} {item.last_name}</Text>
                  <Text style={styles.username}>@{item.username}</Text>
                </View>
                {status === null && (
                  <Button title="Send request" onPress={() => handleSendRequest(item.id)} style={styles.smallBtn} />
                )}
                {status === 'connected' && <Text style={styles.statusText}>Connected</Text>}
                {status === 'pending_sent' && <Text style={styles.statusText}>Pending</Text>}
                {status === 'pending_incoming' && <Text style={styles.statusText}>Pending</Text>}
              </Card>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  search: { margin: 16, marginBottom: 0 },
  hint: { padding: 24, fontSize: typography.sizes.sm, color: colors.textMuted },
  list: { padding: 16 },
  row: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  rowText: { flex: 1 },
  name: { fontSize: typography.sizes.base, fontWeight: typography.weights.semibold, color: colors.text },
  username: { fontSize: typography.sizes.sm, color: colors.textSecondary },
  smallBtn: { paddingVertical: 8, paddingHorizontal: 16 },
  statusText: { fontSize: typography.sizes.sm, color: colors.textSecondary },
});
