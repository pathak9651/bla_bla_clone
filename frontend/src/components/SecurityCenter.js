import { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { theme } from "../constants/theme";
import { changePassword } from "../services/auth";

export default function SecurityCenter({ token }) {
  const [visible, setVisible] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit() {
    setError("");
    setMessage("");
    if (newPassword !== confirmation) {
      setError("New passwords do not match");
      return;
    }
    try {
      await changePassword(token, currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmation("");
      setMessage("Password changed successfully.");
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  function close() {
    setVisible(false);
    setError("");
    setMessage("");
  }

  return (
    <>
      <Pressable onPress={() => setVisible(true)} style={styles.row}>
        <MaterialCommunityIcons color={theme.colors.primary} name="lock-outline" size={21} />
        <Text style={styles.label}>Password and security</Text>
        <MaterialCommunityIcons color={theme.colors.muted} name="chevron-right" size={20} />
      </Pressable>
      <Modal animationType="slide" onRequestClose={close} visible={visible}>
        <View style={styles.modal}>
          <View style={styles.header}>
            <Text style={styles.title}>Password and security</Text>
            <Pressable onPress={close}>
              <MaterialCommunityIcons color={theme.colors.text} name="close" size={25} />
            </Pressable>
          </View>
          <Text style={styles.description}>Change your RideGo account password.</Text>
          <TextInput
            onChangeText={setCurrentPassword}
            placeholder="Current password"
            secureTextEntry
            style={styles.input}
            value={currentPassword}
          />
          <TextInput
            onChangeText={setNewPassword}
            placeholder="New password (minimum 12 characters)"
            secureTextEntry
            style={styles.input}
            value={newPassword}
          />
          <TextInput
            onChangeText={setConfirmation}
            placeholder="Confirm new password"
            secureTextEntry
            style={styles.input}
            value={confirmation}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {message ? <Text style={styles.success}>{message}</Text> : null}
          <Pressable onPress={submit} style={styles.button}>
            <Text style={styles.buttonText}>Change password</Text>
          </Pressable>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  modal: { backgroundColor: theme.colors.background, flex: 1, padding: 24, paddingTop: 55 },
  header: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", marginBottom: 24 },
  title: { color: theme.colors.text, fontSize: 21, fontWeight: "700" },
  description: { color: theme.colors.muted, marginBottom: 16 },
  input: { backgroundColor: theme.colors.input, borderColor: theme.colors.border, borderRadius: 8, borderWidth: 1, color: theme.colors.text, marginBottom: 12, padding: 14 },
  error: { color: theme.colors.error, marginBottom: 12 },
  success: { color: "#027a48", marginBottom: 12 },
  button: { alignItems: "center", backgroundColor: theme.colors.primary, borderRadius: 8, padding: 15 },
  buttonText: { color: theme.colors.white, fontWeight: "700" },
  row: { alignItems: "center", borderBottomColor: theme.colors.border, borderBottomWidth: 1, flexDirection: "row", minHeight: 52, paddingVertical: 8 },
  label: { color: theme.colors.text, flex: 1, fontSize: 14, marginLeft: 12 },
});
