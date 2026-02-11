import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { AuthStackParamList } from '../../navigation/types';
import { supabase } from '../../lib/supabase';
import { Button, Input, SocialAuthButtons } from '../../components';
import { useToast } from '../../context/ToastContext';
import { useDebounce } from '../../hooks/useDebounce';
import { colors, typography } from '../../theme';

const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,20}$/;

type Nav = NativeStackNavigationProp<AuthStackParamList, 'SignUp'>;

export function SignUpScreen() {
  const navigation = useNavigation<Nav>();
  const { show } = useToast();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [usernameAvailable, setUsernameAvailable] = useState<boolean | null>(null);
  const [error, setError] = useState<Record<string, string>>({});

  const debouncedUsername = useDebounce(username, 400);

  React.useEffect(() => {
    if (!debouncedUsername) {
      setUsernameAvailable(null);
      return;
    }
    if (!USERNAME_REGEX.test(debouncedUsername)) {
      setUsernameAvailable(false);
      return;
    }
    (async () => {
      const { data } = await supabase.from('profiles').select('id').eq('username', debouncedUsername.toLowerCase()).maybeSingle();
      setUsernameAvailable(!data);
    })();
  }, [debouncedUsername]);

  const validate = () => {
    const err: Record<string, string> = {};
    if (!firstName.trim()) err.firstName = 'First name is required';
    if (!lastName.trim()) err.lastName = 'Last name is required';
    if (!username.trim()) err.username = 'Username is required';
    else if (!USERNAME_REGEX.test(username)) err.username = '3–20 characters, letters, numbers, underscore only';
    else if (usernameAvailable === false) err.username = 'Username is taken';
    if (!email.trim()) err.email = 'Email is required';
    if (!password) err.password = 'Password is required';
    if (password.length < 6) err.password = 'Password must be at least 6 characters';
    setError(err);
    return Object.keys(err).length === 0;
  };

  const signUp = async () => {
    if (!validate()) return;
    setLoading(true);
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { first_name: firstName.trim(), last_name: lastName.trim(), username: username.trim().toLowerCase() } },
    });
    if (authError) {
      setLoading(false);
      show(authError.message, 'error');
      return;
    }
    if (authData.user) {
      const { error: profileError } = await supabase.from('profiles').insert({
        id: authData.user.id,
        email: email.trim(),
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        username: username.trim().toLowerCase(),
      });
      if (profileError) {
        setLoading(false);
        show(profileError.message, 'error');
        return;
      }
    }
    setLoading(false);
    show('Account created. Sign in to continue.', 'success');
    navigation.navigate('SignIn');
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Input label="First name" value={firstName} onChangeText={setFirstName} placeholder="First name" error={error.firstName} />
        <Input label="Last name" value={lastName} onChangeText={setLastName} placeholder="Last name" error={error.lastName} />
        <Input
          label="Username"
          value={username}
          onChangeText={(t) => { setUsername(t); setUsernameAvailable(null); }}
          placeholder="username"
          autoCapitalize="none"
          autoCorrect={false}
          error={error.username}
        />
        {username.length >= 3 && usernameAvailable !== null && (
          <Text style={[styles.hint, usernameAvailable ? styles.hintOk : styles.hintError]}>
            {usernameAvailable ? 'Username available' : 'Username taken'}
          </Text>
        )}
        <Input
          label="Email"
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          error={error.email}
        />
        <Input
          label="Password"
          value={password}
          onChangeText={setPassword}
          placeholder="At least 6 characters"
          secureTextEntry
          error={error.password}
        />
        <Button title="Create account" onPress={signUp} loading={loading} style={styles.button} />
        <View style={styles.divider}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>or</Text>
          <View style={styles.dividerLine} />
        </View>
        <SocialAuthButtons onError={(m) => show(m, 'error')} onSuccess={() => show('Welcome', 'success')} />
        <TouchableOpacity onPress={() => navigation.navigate('SignIn')} style={styles.link}>
          <Text style={styles.linkText}>Already have an account? Sign in</Text>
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
  hint: { fontSize: typography.sizes.xs, marginTop: -8, marginBottom: 12 },
  hintOk: { color: colors.success },
  hintError: { color: colors.error },
});
