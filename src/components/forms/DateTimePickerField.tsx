import { useState } from "react";
import {
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { DateTimePicker } from "@expo/ui/community/datetime-picker";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { tokens } from "@/theme/tokens";

type PickerKind = "date" | "time";

type DateTimePickerFieldProps = {
  kind: PickerKind;
  value: string;
  dateValue: Date;
  onChange: (value: Date) => void;
  onTextChange: (value: string) => void;
  formatValue: (value: Date) => string;
  error?: string;
  testID: string;
};

export function DateTimePickerField({
  kind,
  value,
  dateValue,
  onChange,
  onTextChange,
  formatValue,
  error,
  testID,
}: DateTimePickerFieldProps) {
  const [visible, setVisible] = useState(false);
  const [draftValue, setDraftValue] = useState(dateValue);
  const insets = useSafeAreaInsets();
  const label = kind === "date" ? "Date" : "Time";
  const accessibilityLabel = kind === "date" ? "Event date" : "Event start time";

  const openPicker = () => {
    setDraftValue(dateValue);
    setVisible(true);
  };

  const selectValue = (_event: unknown, selectedValue: Date) => {
    if (Platform.OS === "android") {
      onChange(selectedValue);
      setVisible(false);
      return;
    }
    setDraftValue(selectedValue);
  };

  const confirmSelection = () => {
    onChange(draftValue);
    setVisible(false);
  };

  return (
    <View style={styles.field}>
      {Platform.OS === "web" ? (
        <>
          <Text style={styles.label}>{label}</Text>
          <TextInput
            testID={testID}
            accessibilityRole="text"
            accessibilityLabel={accessibilityLabel}
            accessibilityState={{ disabled: false }}
            value={value}
            onChangeText={onTextChange}
            placeholder={kind === "date" ? "Fri, Oct 17" : "6:00 PM"}
            placeholderTextColor={tokens.colors.textSecondary}
            style={[styles.trigger, styles.webInput, error ? styles.invalid : undefined]}
          />
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        </>
      ) : (
        <>
          <Text style={styles.label}>{label}</Text>
          <TouchableOpacity
            activeOpacity={0.75}
            testID={testID}
            accessibilityRole="button"
            accessibilityLabel={value ? `${accessibilityLabel}, ${value}` : `Choose ${accessibilityLabel.toLowerCase()}`}
            accessibilityState={{ disabled: false }}
            onPress={openPicker}
            style={styles.trigger}
          >
            <Text numberOfLines={1} style={[styles.value, !value && styles.placeholder]}>
              {value || (kind === "date" ? "Select date" : "Select time")}
            </Text>
            <Text accessible={false} style={styles.icon}>{kind === "date" ? "▦" : "◷"}</Text>
          </TouchableOpacity>
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        </>
      )}

      {Platform.OS === "android" && visible ? (
        <DateTimePicker
          value={dateValue}
          mode={kind}
          presentation="dialog"
          display="default"
          accentColor={tokens.colors.primary}
          positiveButton={{ label: "Select" }}
          negativeButton={{ label: "Cancel" }}
          onValueChange={selectValue}
          onDismiss={() => setVisible(false)}
          style={styles.nativePicker}
        />
      ) : null}

      {Platform.OS === "ios" ? (
        <Modal
          visible={visible}
          transparent
          animationType="slide"
          onRequestClose={() => setVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={[styles.pickerSheet, { paddingBottom: Math.max(insets.bottom, tokens.spacing[16]) }]}>
              <View style={styles.sheetHeader}>
                <TouchableOpacity
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  accessibilityLabel={`Cancel ${label.toLowerCase()} selection`}
                  accessibilityState={{ disabled: false }}
                  onPress={() => setVisible(false)}
                  style={styles.sheetButton}
                >
                  <Text style={styles.cancelText}>Cancel</Text>
                </TouchableOpacity>
                <Text accessibilityRole="header" style={styles.sheetTitle}>Choose {label.toLowerCase()}</Text>
                <TouchableOpacity
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  accessibilityLabel={`Confirm ${label.toLowerCase()}`}
                  accessibilityState={{ disabled: false }}
                  onPress={confirmSelection}
                  style={styles.sheetButton}
                >
                  <Text style={styles.doneText}>Done</Text>
                </TouchableOpacity>
              </View>
              <DateTimePicker
                value={draftValue}
                mode={kind}
                display="spinner"
                accentColor={tokens.colors.primary}
                themeVariant="light"
                onValueChange={selectValue}
                style={styles.nativePicker}
              />
              <Text style={styles.selectedValue}>{formatValue(draftValue)}</Text>
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { flex: 1, minWidth: 0, marginTop: tokens.spacing[16] },
  label: { color: tokens.colors.textPrimary, fontSize: 14, fontWeight: "600", marginBottom: 7 },
  trigger: {
    alignItems: "center",
    backgroundColor: tokens.colors.surface,
    borderColor: tokens.colors.border,
    borderRadius: tokens.radius.lg,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 48,
    paddingHorizontal: 14,
  },
  webInput: { color: tokens.colors.textPrimary, fontSize: 14, paddingVertical: 0 },
  value: { color: tokens.colors.textPrimary, flex: 1, fontSize: 14 },
  placeholder: { color: tokens.colors.textSecondary },
  icon: { color: tokens.colors.primary, fontSize: 20, marginLeft: tokens.spacing[8] },
  error: { color: tokens.colors.errorText, fontSize: 12, marginTop: 5 },
  invalid: { borderColor: tokens.colors.error },
  modalBackdrop: { backgroundColor: "rgba(20,20,22,0.35)", flex: 1, justifyContent: "flex-end" },
  pickerSheet: {
    backgroundColor: tokens.colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    minHeight: 340,
    paddingBottom: tokens.spacing[16],
    paddingHorizontal: tokens.spacing[16],
  },
  sheetHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", minHeight: 56 },
  sheetButton: { alignItems: "center", justifyContent: "center", minHeight: 44, minWidth: 64 },
  sheetTitle: { color: tokens.colors.textPrimary, fontSize: 15, fontWeight: "600" },
  cancelText: { color: tokens.colors.textSecondary, fontSize: 14 },
  doneText: { color: tokens.colors.primary, fontSize: 14, fontWeight: "600" },
  nativePicker: { alignSelf: "stretch", height: 220, width: "100%" },
  selectedValue: { color: tokens.colors.textSecondary, fontSize: 14, textAlign: "center" },
});
