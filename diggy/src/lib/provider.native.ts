// 네이티브(iOS/Android): C++ 로 구현된 react-native-quick-crypto 를 쓴다. (개발 빌드 필요, Expo Go 불가)
import QuickCrypto from 'react-native-quick-crypto';
import { providerFromNodeCrypto } from './nodeStyleProvider';

export const provider = providerFromNodeCrypto(QuickCrypto as never);
