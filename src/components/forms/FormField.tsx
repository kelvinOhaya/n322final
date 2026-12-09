import { StyleSheet, Text, TextInput, View } from "react-native";
import { tokens } from "@/theme/tokens";

type FormFieldProps = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  accessibilityLabel: string;
  error?: string;
  multiline?: boolean;
  keyboardType?: "default" | "numeric" | "decimal-pad";
  testID?: string;
  editable?: boolean;
};

export function FormField({ label, value, onChangeText, placeholder, accessibilityLabel, error, multiline = false, keyboardType = "default", testID, editable = true }: FormFieldProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        testID={testID}
        accessibilityRole="text"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled: !editable }}
        editable={editable}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={tokens.colors.textSecondary}
        keyboardType={keyboardType}
        multiline={multiline}
        textAlignVertical={multiline ? "top" : "center"}
        style={[styles.input, multiline && styles.multiline, error && styles.invalid, !editable && styles.disabled]}
      />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { marginTop: 16 },
  label: { color: tokens.colors.textPrimary, fontSize: 14, fontWeight: "600", marginBottom: 7 },
  input: { backgroundColor: tokens.colors.surface, borderColor: tokens.colors.border, borderRadius: tokens.radius.lg, borderWidth: 1, color: tokens.colors.textPrimary, fontSize: 15, minHeight: 48, paddingHorizontal: 14, paddingVertical: 12 },
  multiline: { minHeight: 104 },
  invalid: { borderColor: tokens.colors.error },
  disabled: { opacity: 0.68 },
  error: { color: "#9c3340", fontSize: 12, marginTop: 5 },
});
