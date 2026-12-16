import { Platform } from "react-native";
import { createMMKV, type MMKV } from "react-native-mmkv";
import { createJSONStorage, type StateStorage } from "zustand/middleware";

let mmkvInstance: MMKV | null = null;

function getMmkv(): MMKV | null {
  if (Platform.OS === "web") {
    return null;
  }
  if (!mmkvInstance) {
    mmkvInstance = createMMKV({ id: "kiroku-storage" });
  }
  return mmkvInstance;
}

export const mmkvStateStorage: StateStorage = {
  getItem: (name: string): string | null => {
    if (Platform.OS === "web") {
      try {
        return window.localStorage.getItem(name);
      } catch {
        return null;
      }
    }
    try {
      return getMmkv()?.getString(name) ?? null;
    } catch {
      return null;
    }
  },
  setItem: (name: string, value: string): void => {
    if (Platform.OS === "web") {
      try {
        window.localStorage.setItem(name, value);
      } catch {
        // Ignore storage write errors on web
      }
      return;
    }
    try {
      getMmkv()?.set(name, value);
    } catch {
      // Ignore storage write errors on native
    }
  },
  removeItem: (name: string): void => {
    if (Platform.OS === "web") {
      try {
        window.localStorage.removeItem(name);
      } catch {
        // Ignore storage delete errors on web
      }
      return;
    }
    try {
      getMmkv()?.remove(name);
    } catch {
      // Ignore storage delete errors on native
    }
  },
};

export function createMmkvJsonStorage<T>() {
  return createJSONStorage<T>(() => mmkvStateStorage);
}
