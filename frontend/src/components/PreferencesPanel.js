import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { theme } from "../constants/theme";
import { useTranslation } from "../constants/i18n";

const DEFAULT_PREFERENCES = {
  notificationsEnabled: true,
  locationEnabled: true,
  language: "English",
};

export default function PreferencesPanel({ userId, language = "en", onLanguageChange, showLocation = true }) {
  const t = useTranslation(language);
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(`ridego.preferences.${userId}`)
      .then((stored) => {
        if (active && stored) {
          const saved = JSON.parse(stored);
          setPreferences({ ...DEFAULT_PREFERENCES, ...saved });
          if (saved.languageCode && onLanguageChange) onLanguageChange(saved.languageCode);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [userId]);

  function updatePreference(key, value) {
    const updated = { ...preferences, [key]: value };
    setPreferences(updated);
    AsyncStorage.setItem(`ridego.preferences.${userId}`, JSON.stringify(updated)).catch(() => {});
  }

  function changeLanguage() {
    const languageCode = language === "en" ? "hi" : "en";
    const languageLabel = languageCode === "en" ? "English" : "Hindi";
    const updated = { ...preferences, language: languageLabel, languageCode };
    setPreferences(updated);
    AsyncStorage.setItem(`ridego.preferences.${userId}`, JSON.stringify(updated)).catch(() => {});
    onLanguageChange?.(languageCode);
  }

  return (
    <View>
      <PreferenceSwitch
        icon="bell-outline"
        label={t.notifications}
        onValueChange={(value) => updatePreference("notificationsEnabled", value)}
        value={preferences.notificationsEnabled}
      />
      {showLocation ? (
        <PreferenceSwitch
          icon="map-marker-radius-outline"
          label={t.locationServices}
          onValueChange={(value) => updatePreference("locationEnabled", value)}
          value={preferences.locationEnabled}
        />
      ) : null}
      <Pressable onPress={changeLanguage} style={styles.row}>
        <MaterialCommunityIcons color={theme.colors.primary} name="translate" size={21} />
        <Text style={styles.label}>{t.language}</Text>
        <Text style={styles.value}>{preferences.language}</Text>
        <MaterialCommunityIcons color={theme.colors.muted} name="chevron-right" size={20} />
      </Pressable>
    </View>
  );
}

function PreferenceSwitch({ icon, label, onValueChange, value }) {
  return (
    <View style={styles.row}>
      <MaterialCommunityIcons color={theme.colors.primary} name={icon} size={21} />
      <Text style={styles.label}>{label}</Text>
      <Switch
        onValueChange={onValueChange}
        thumbColor={theme.colors.white}
        trackColor={{ false: theme.colors.borderStrong, true: theme.colors.primary }}
        value={value}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: "center",
    borderBottomColor: theme.colors.border,
    borderBottomWidth: 1,
    flexDirection: "row",
    minHeight: 52,
    paddingVertical: 8,
  },
  label: { color: theme.colors.text, flex: 1, fontSize: 14, marginLeft: 12 },
  value: { color: theme.colors.muted, fontSize: 14, marginRight: 6 },
});
