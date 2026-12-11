// 생체인증으로 금고 키를 꺼내는 저장소. 웹에서는 지원하지 않는다.
export const secure = {
  async available() { return false; },
  async authenticate(_reason: string) { return false; },
  async getKey(): Promise<string | null> { return null; },
  async setKey(_b64key: string) {},
  async deleteKey() {},
  async hasKey() { return false; },
};
