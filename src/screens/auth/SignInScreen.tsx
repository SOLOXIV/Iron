import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { AuthStackParamList } from '../../navigation/types';
import { supabase } from '../../lib/supabase';
import { Button, Input, SocialAuthButtons } from '../../components';
import { useToast } from '../../context/ToastContext';
import { colors, typography } from '../../theme';

type Nav = NativeStackNavigationProp<AuthStackParamList, 'SignIn'>;

export function SignInScreen() {
  const navigation = useNavigation<Nav>();
  const { show } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ email?: string; password?: string }>({});

  const validate = () => {
    const err: { email?: string; password?: string } = {};
    if (!email.trim()) err.email = 'Email is required';
    if (!password) err.password = 'Password is required';
    if (password.length < 6) err.password = 'Password must be at least 6 characters';
    setError(err);
    return Object.keys(err).length === 0;
  };

  const signIn = async () => {
    if (!validate()) return;
    setLoading(true);
    const { error: e } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setLoading(false);
    if (e) {
      show(e.message, 'error');
      return;
    }
    show('Signed in', 'success');
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Input
          label="Email"
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          error={error.email}
        />
        <Input
          label="Password"
          value={password}
          onChangeText={setPassword}
          placeholder="••••••••"
          secureTextEntry
          error={error.password}
        />
        <Button title="Sign in" onPress={signIn} loading={loading} style={styles.button} />
        <View style={styles.divider}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>or</Text>
          <View style={styles.dividerLine} />
        </View>
        <SocialAuthButtons onError={(m) => show(m, 'error')} onSuccess={() => show('Signed in', 'success')} />
        <TouchableOpacity onPress={() => navigation.navigate('SignUp')} style={styles.link}>
          <Text style={styles.linkText}>Create account</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: 24, paddingTop: 8 },
  button: { marginTop: 8 },
  divider: { flexDirection: 'row', alignItems: 'center', marginVertical: 20, gap: 12 },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { fontSize: typography.sizes.sm, color: colors.textMuted },
  link: { marginTop: 24, alignItems: 'center' },
  linkText: { fontSize: typography.sizes.base, color: colors.primary, fontWeight: typography.weights.medium },
});
