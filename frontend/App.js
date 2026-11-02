import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import HomeScreen from "./src/screens/HomeScreen";
import OnboardingScreen, { loadOnboardingState } from "./src/screens/OnboardingScreen";
import { theme } from "./src/constants/theme";

export default function App() {
  const [loading, setLoading] = useState(true);
  const [onboardingComplete, setOnboardingComplete] = useState(false);
  const [language, setLanguage] = useState("en");

  useEffect(() => {
    loadOnboardingState()
      .then((state) => {
        setOnboardingComplete(state.complete);
        setLanguage(state.language);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <View style={styles.container}>
      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={theme.colors.primary} size="large" />
        </View>
      ) : onboardingComplete ? (
        <HomeScreen language={language} />
      ) : (
        <OnboardingScreen
          onComplete={(selectedLanguage) => {
            setLanguage(selectedLanguage);
            setOnboardingComplete(true);
          }}
        />
      )}
      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loading: { alignItems: "center", flex: 1, justifyContent: "center" },
});
