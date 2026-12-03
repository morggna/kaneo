import { CircleAlert, CircleCheck } from "lucide-react-native";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Animated, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/theme";

import { Txt } from "./text";

type Kind = "success" | "error" | "info";
export type ToastAction = { label: string; onPress: () => void };
type ToastApi = {
  show: (message: string, kind?: Kind, action?: ToastAction) => void;
};

const ToastContext = createContext<ToastApi>({ show: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

/** One toast at a time, above the bottom bar; replaces Material snackbars. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<{
    message: string;
    kind: Kind;
    action?: ToastAction;
    key: number;
  } | null>(null);
  const [opacity] = useState(() => new Animated.Value(0));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seqRef = useRef(0);
  const activeKeyRef = useRef(0);
  const consumedKeyRef = useRef(0);

  const dismiss = useCallback(
    (targetKey: number) => {
      if (activeKeyRef.current !== targetKey) return;
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
      Animated.timing(opacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished && activeKeyRef.current === targetKey) {
          setToast(null);
        }
      });
    },
    [opacity],
  );

  const show = useCallback(
    (message: string, kind: Kind = "info", action?: ToastAction) => {
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
      const key = ++seqRef.current;
      activeKeyRef.current = key;
      opacity.stopAnimation();
      setToast({ message, kind, action, key });
      Animated.timing(opacity, {
        toValue: 1,
        duration: 160,
        useNativeDriver: true,
      }).start();
      const duration = action ? 4500 : kind === "error" ? 4000 : 2600;
      timer.current = setTimeout(() => {
        dismiss(key);
      }, duration);
    },
    [dismiss, opacity],
  );

  const api = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      {toast ? (
        <Animated.View
          pointerEvents={toast.action ? "box-none" : "none"}
          style={{
            position: "absolute",
            left: 16,
            right: 16,
            bottom: insets.bottom + 84,
            opacity,
            transform: [
              {
                translateY: opacity.interpolate({
                  inputRange: [0, 1],
                  outputRange: [8, 0],
                }),
              },
            ],
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              minHeight: 48,
              paddingHorizontal: 14,
              paddingVertical: 12,
              borderRadius: 12,
              backgroundColor: c.toast,
              borderWidth: 1,
              borderColor: c.hairline,
              boxShadow: c.overlay,
            }}
          >
            {toast.kind === "success" ? (
              <CircleCheck size={18} color={c.successFg} strokeWidth={2} />
            ) : toast.kind === "error" ? (
              <CircleAlert size={18} color={c.dangerRing} strokeWidth={2} />
            ) : null}
            <Txt variant="bodySm" color={c.onToast} style={{ flex: 1 }}>
              {toast.message}
            </Txt>
            {toast.action ? (
              <Pressable
                onPress={() => {
                  const key = toast.key;
                  if (consumedKeyRef.current === key) return;
                  consumedKeyRef.current = key;
                  const runAction = toast.action?.onPress;
                  dismiss(key);
                  runAction?.();
                }}
                hitSlop={8}
                style={({ pressed }) => ({
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 8,
                  backgroundColor: c.fill,
                  opacity: pressed ? 0.65 : 1,
                })}
              >
                <Txt variant="meta" weight="semibold" color={c.ink}>
                  {toast.action.label}
                </Txt>
              </Pressable>
            ) : null}
          </View>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}
