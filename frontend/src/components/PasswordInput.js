import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { theme } from "../constants/theme";

export default function PasswordInput({ onChangeText, placeholder, value }) {
  const [visible, setVisible] = useState(false);

  return (
    <View style={styles.container}>
      <TextInput
        autoCapitalize="none"
        onChangeText={onChangeText}
        placeholder={placeholder}
        secureTextEntry={!visible}
        style={styles.input}
        value={value}
      />
      <Pressable
        accessibilityLabel={visible ? "Hide password" : "Show password"}
        accessibilityRole="button"
        onPress={() => setVisible((current) => !current)}
        style={styles.toggle}
      >
        <Ionicons
          color={theme.colors.muted}
          name={visible ? "eye-off-outline" : "eye-outline"}
          size={22}
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    backgroundColor: theme.colors.input,
    borderColor: theme.colors.primary,
    borderRadius: theme.radius.input,
    borderWidth: 1,
    flexDirection: "row",
    marginTop: 12,
  },
  input: {
    flex: 1,
    color: theme.colors.text,
    padding: theme.spacing.medium,
  },
  toggle: {
    padding: 12,
  },
});
