import { useEffect } from "react";
import { Stack } from "expo-router";
import { startFirebaseSync } from "@/firebase/sync";
import { traceFirebaseActivity } from "@/firebase/diagnostics";

export default function RootLayout() {
  useEffect(() => {
    traceFirebaseActivity("root effect setup");
    const stop = startFirebaseSync();
    return () => {
      traceFirebaseActivity("root effect cleanup");
      stop();
    };
  }, []);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" options={{ animation: "none" }} />
    </Stack>
  );
}
