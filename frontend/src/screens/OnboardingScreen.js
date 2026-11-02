import AsyncStorage from "@react-native-async-storage/async-storage";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { languages, useTranslation } from "../constants/i18n";
import { theme } from "../constants/theme";

const LANGUAGE_KEY = "ridego.language";
const ONBOARDING_KEY = "ridego.onboarding.complete";

export async function loadOnboardingState() {
  const [complete, language] = await Promise.all([
    AsyncStorage.getItem(ONBOARDING_KEY),
    AsyncStorage.getItem(LANGUAGE_KEY),
  ]);
  return { complete: complete === "true", language: language || "en" };
}

export default function OnboardingScreen({ onComplete }) {
  const [step, setStep] = useState(0);
  const [language, setLanguage] = useState("en");
  const fade = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.82)).current;
  const t = useTranslation(language);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, friction: 6, useNativeDriver: true }),
    ]).start();
  }, [fade, scale]);

  async function finish() {
    await AsyncStorage.multiSet([
      [LANGUAGE_KEY, language],
      [ONBOARDING_KEY, "true"],
    ]);
    onComplete(language);
  }

  return (
    <View style={styles.container}>
      {step < 2 ? (
        <Animated.View style={[styles.hero, { opacity: fade, transform: [{ scale }] }]}>
          <View style={styles.logoCircle}>
            <MaterialCommunityIcons color={theme.colors.white} name="car-multiple" size={58} />
          </View>
          <Text style={styles.logo}>RideGo</Text>
          <Text style={styles.title}>{step === 0 ? t.welcome : t.aboutTitle}</Text>
          <Text style={styles.body}>{step === 0 ? t.welcomeSubtitle : t.aboutBody}</Text>
        </Animated.View>
      ) : (
        <View style={styles.languagePanel}>
          <View style={styles.smallLogo}>
            <MaterialCommunityIcons color={theme.colors.primary} name="translate" size={30} />
          </View>
          <Text style={styles.title}>{t.chooseLanguage}</Text>
          <Text style={styles.body}>{t.languageSubtitle}</Text>
          {languages.map((option) => (
            <Pressable
              key={option.code}
              onPress={() => setLanguage(option.code)}
              style={[styles.languageOption, language === option.code && styles.languageSelected]}
            >
              <Text style={styles.languageLabel}>{option.nativeLabel}</Text>
              <Text style={styles.languageEnglish}>{option.label}</Text>
              {language === option.code ? (
                <MaterialCommunityIcons color={theme.colors.primary} name="check-circle" size={22} />
              ) : null}
            </Pressable>
          ))}
        </View>
      )}
      <View style={styles.footer}>
        <View style={styles.dots}>
          {[0, 1, 2].map((item) => <View key={item} style={[styles.dot, item === step && styles.activeDot]} />)}
        </View>
        <Pressable onPress={() => (step === 2 ? finish() : setStep(step + 1))} style={styles.button}>
          <Text style={styles.buttonText}>{step === 0 ? t.next : step === 1 ? t.getStarted : t.continue}</Text>
          <MaterialCommunityIcons color={theme.colors.white} name="arrow-right" size={20} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: theme.colors.background, flex: 1, justifyContent: "space-between", padding: theme.spacing.large },
  hero: { alignItems: "center", flex: 1, justifyContent: "center" },
  logoCircle: { alignItems: "center", backgroundColor: theme.colors.primary, borderRadius: 58, height: 116, justifyContent: "center", width: 116 },
  logo: { color: theme.colors.primary, fontSize: 36, fontWeight: "800", marginTop: theme.spacing.medium },
  title: { color: theme.colors.text, fontSize: 25, fontWeight: "800", marginTop: theme.spacing.large, textAlign: "center" },
  body: { color: theme.colors.muted, fontSize: 15, lineHeight: 23, marginTop: theme.spacing.small, maxWidth: 350, textAlign: "center" },
  languagePanel: { alignItems: "center", flex: 1, justifyContent: "center" },
  smallLogo: { alignItems: "center", backgroundColor: theme.colors.primarySoft, borderRadius: 30, height: 60, justifyContent: "center", width: 60 },
  languageOption: { alignItems: "center", borderColor: theme.colors.borderStrong, borderRadius: theme.radius.card, borderWidth: 1, flexDirection: "row", marginTop: theme.spacing.small, padding: theme.spacing.medium, width: "100%" },
  languageSelected: { backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.primary },
  languageLabel: { color: theme.colors.text, fontSize: 16, fontWeight: "700", flex: 1 },
  languageEnglish: { color: theme.colors.muted, marginRight: theme.spacing.small },
  footer: { width: "100%" },
  dots: { alignItems: "center", flexDirection: "row", justifyContent: "center", marginBottom: theme.spacing.medium },
  dot: { backgroundColor: theme.colors.borderStrong, borderRadius: 4, height: 8, marginHorizontal: 4, width: 8 },
  activeDot: { backgroundColor: theme.colors.primary, width: 24 },
  button: { alignItems: "center", backgroundColor: theme.colors.primary, borderRadius: theme.radius.input, flexDirection: "row", justifyContent: "center", padding: theme.spacing.medium },
  buttonText: { color: theme.colors.white, fontSize: 16, fontWeight: "700", marginRight: theme.spacing.small },
});
