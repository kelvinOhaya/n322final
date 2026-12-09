import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppButton } from "@/components/ui/AppButton";
import { useAuth } from "@/hooks/useAuth";
import { tokens } from "@/theme/tokens";

export default function SignInScreen() {
  const { isAuthenticated, signIn, createAccount } = useAuth();
  const { mode: requestedModeParam } = useLocalSearchParams<{ mode?: string | string[] }>();
  const requestedMode = Array.isArray(requestedModeParam) ? requestedModeParam[0] : requestedModeParam;
  const [mode, setMode] = useState<"signIn" | "create">(requestedMode === "create" ? "create" : "signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError("");
    if (!email.trim() || password.length < 6) {
      setError("Enter a valid email and a password with at least 6 characters.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "create") await createAccount(email, password);
      else await signIn(email, password);
      router.back();
    } catch (reason) {
      const code = (reason as { code?: string }).code;
      setError(code === "auth/email-already-in-use"
        ? "That email already has an account. Sign in instead."
        : code === "auth/invalid-email"
          ? "Enter a valid email address."
          : code === "auth/weak-password"
            ? "Choose a stronger password with at least 6 characters."
        : code === "auth/invalid-credential" || code === "auth/wrong-password"
          ? "Email or password is incorrect."
          : code === "auth/operation-not-allowed"
            ? "Email and password sign-in is not enabled for this Firebase project yet."
            : "Could not authenticate. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.safeArea}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <TouchableOpacity activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="Go back" accessibilityState={{ disabled: false }} onPress={() => router.back()} style={styles.backButton}>
            <Text style={styles.backLabel}>‹</Text>
          </TouchableOpacity>
          <Text accessibilityRole="header" style={styles.title}>{isAuthenticated ? "Account" : mode === "create" ? "Create your account" : "Sign in to continue"}</Text>
          {isAuthenticated ? (
            <>
              <Text style={styles.description}>You’re signed in. Your joins, RSVPs, and organizer actions sync with your account.</Text>
              <AppButton label="Done" accessibilityLabel="Return to the app" onPress={() => router.back()} style={styles.doneButton} />
            </>
          ) : (
            <>
              <Text style={styles.description}>Browsing stays open to everyone. Sign in to join clubs, RSVP, create, or edit.</Text>
              <Text style={styles.fieldLabel}>Email</Text>
              <TextInput accessibilityRole="text" accessibilityLabel="Email address" accessibilityState={{ disabled: busy }} editable={!busy} autoCapitalize="none" autoComplete="email" keyboardType="email-address" value={email} onChangeText={setEmail} placeholder="you@example.com" style={styles.input} />
              <Text style={styles.fieldLabel}>Password</Text>
              <TextInput accessibilityRole="text" accessibilityLabel="Password" accessibilityState={{ disabled: busy }} editable={!busy} autoCapitalize="none" secureTextEntry value={password} onChangeText={setPassword} placeholder="At least 6 characters" style={styles.input} />
              {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
              <TouchableOpacity
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel={mode === "create" ? "Create account" : "Sign in"}
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                onPress={submit}
                style={styles.signInButton}
              >
                <Text numberOfLines={1} style={styles.signInButtonLabel}>{busy ? "Please wait…" : mode === "create" ? "Create Account" : "Sign In"}</Text>
              </TouchableOpacity>
              <TouchableOpacity activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={mode === "create" ? "Switch to sign in" : "Switch to create account"} accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => { setError(""); setMode(mode === "create" ? "signIn" : "create"); }} style={styles.modeButton}>
                <Text style={styles.modeText}>{mode === "create" ? "Already have an account? Sign in" : "New here? Create an account"}</Text>
              </TouchableOpacity>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: tokens.colors.background, flex: 1 },
  flex: { flex: 1 },
  content: { flexGrow: 1, justifyContent: "center", padding: tokens.spacing[24] },
  backButton: { alignItems: "center", height: tokens.sizes.touchTarget, justifyContent: "center", marginBottom: tokens.spacing[16], width: tokens.sizes.touchTarget },
  backLabel: { color: tokens.colors.textPrimary, fontSize: 36, lineHeight: 40 },
  title: { color: tokens.colors.textPrimary, fontSize: tokens.typography.size[24].fontSize, fontWeight: "700" },
  description: { color: tokens.colors.textSecondary, fontSize: tokens.typography.size[14].fontSize, lineHeight: tokens.typography.size[16].lineHeight, marginTop: tokens.spacing[8] },
  fieldLabel: { color: tokens.colors.textPrimary, fontSize: tokens.typography.size[14].fontSize, fontWeight: "600", marginBottom: tokens.spacing[8], marginTop: tokens.spacing[16] },
  input: { backgroundColor: tokens.colors.surface, borderColor: tokens.colors.border, borderRadius: tokens.radius.lg, borderWidth: 1, color: tokens.colors.textPrimary, minHeight: 48, paddingHorizontal: tokens.spacing[16] },
  error: { color: "#9c3340", fontSize: tokens.typography.size[13].fontSize, marginTop: tokens.spacing[8] },
  signInButton: { alignItems: "center", backgroundColor: tokens.colors.primary, borderRadius: tokens.radius.pill, justifyContent: "center", marginTop: tokens.spacing[24], minHeight: 48, paddingHorizontal: tokens.spacing[20] },
  doneButton: { marginTop: tokens.spacing[24] },
  signInButtonLabel: { color: tokens.colors.onPrimary, fontSize: tokens.typography.size[14].fontSize, fontWeight: "700" },
  modeButton: { alignItems: "center", backgroundColor: tokens.colors.secondary, borderColor: tokens.colors.border, borderRadius: tokens.radius.pill, borderWidth: 1, justifyContent: "center", marginTop: tokens.spacing[12], minHeight: 48, paddingHorizontal: tokens.spacing[20] },
  modeText: { color: tokens.colors.primary, fontSize: tokens.typography.size[14].fontSize, fontWeight: "600", textAlign: "center" },
});
