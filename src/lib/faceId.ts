import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

const FACE_ID_ENABLED_KEY = 'faceIdEnabled';

export async function isFaceIdSupported(): Promise<boolean> {
  const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
  return types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION) ||
    types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT);
}

export async function getFaceIdEnabled(): Promise<boolean> {
  const value = await SecureStore.getItemAsync(FACE_ID_ENABLED_KEY);
  return value === 'true';
}

export async function setFaceIdEnabled(enabled: boolean): Promise<void> {
  if (enabled) {
    await SecureStore.setItemAsync(FACE_ID_ENABLED_KEY, 'true');
  } else {
    await SecureStore.deleteItemAsync(FACE_ID_ENABLED_KEY);
  }
}

export async function authenticateWithFaceId(reason?: string): Promise<boolean> {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: reason ?? 'Unlock to continue',
    fallbackLabel: 'Use password',
  });
  return result.success;
}
