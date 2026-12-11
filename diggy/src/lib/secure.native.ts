import * as LocalAuth from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

const K = 'diggy.biokey';
const OPTS = (reason: string): SecureStore.SecureStoreOptions => ({
  requireAuthentication: true,
  authenticationPrompt: reason,
  keychainAccessible: SecureStore.WHEN_PASSCODE_SET_THIS_DEVICE_ONLY,
});

export const secure = {
  async available() {
    return (await LocalAuth.hasHardwareAsync()) && (await LocalAuth.isEnrolledAsync());
  },
  async authenticate(reason: string) {
    const r = await LocalAuth.authenticateAsync({ promptMessage: reason, cancelLabel: '취소' });
    return r.success;
  },
  /** 기기 인증(지문/Face ID)을 통과해야 값이 나온다 */
  async getKey(): Promise<string | null> {
    try { return await SecureStore.getItemAsync(K, OPTS('Diggy 잠금 해제')); } catch { return null; }
  },
  async setKey(b64key: string) { await SecureStore.setItemAsync(K, b64key, OPTS('Diggy 생체인증 설정'));
    await SecureStore.setItemAsync(K + '.flag', '1');
  },
  async deleteKey() {
    try { await SecureStore.deleteItemAsync(K); await SecureStore.deleteItemAsync(K + '.flag'); } catch { /* 없음 */ }
  },
  async hasKey() {
    try { return !!(await SecureStore.getItemAsync(K + '.flag')); } catch { return false; }
  },
};
