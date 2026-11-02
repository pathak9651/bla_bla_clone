import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useState } from "react";
import { theme } from "../constants/theme";

const termsSections = [
  {
    title: "1. Platform role",
    body: "RideGo is a technology platform that helps users discover rides and communicate with drivers. RideGo does not own, operate, inspect, or control vehicles and is not a transportation provider.",
  },
  {
    title: "2. Travel and accident risk",
    body: "Travel is undertaken at your own risk. RideGo is not responsible for accidents, injuries, death, vehicle damage, delays, route changes, traffic violations, or any loss arising from a vehicle, driver, passenger, or journey. Users must use their own judgment and follow applicable safety and traffic laws.",
  },
  {
    title: "3. Theft, forgery, and unlawful conduct",
    body: "RideGo is not responsible for theft, loss, damage, forgery, identity misuse, false documents, fraud, misrepresentation, or other unlawful acts committed by users, drivers, passengers, or third parties. Do not upload forged documents or use another person's identity. Suspected unlawful activity should be reported to the appropriate authorities and RideGo support.",
  },
  {
    title: "4. User and driver responsibilities",
    body: "Users must provide accurate account information and behave respectfully. Drivers are responsible for having a valid licence, registration, insurance, permits, a safe vehicle, and any legally required approvals. Drivers must not accept passengers when they are impaired, unsafe to drive, or unable to comply with the law.",
  },
  {
    title: "5. Verification limitations",
    body: "Document review and account approval are administrative checks and are not a guarantee of a person's identity, character, driving ability, vehicle condition, or safety. Always verify details independently before travelling.",
  },
  {
    title: "6. Emergency and complaints",
    body: "For an emergency, contact local emergency services first. Use RideGo support for platform complaints, safety reports, or account concerns. RideGo may suspend accounts or cooperate with lawful investigations.",
  },
  {
    title: "7. Acceptance",
    body: "By using RideGo, you confirm that you have read these terms, understand the risks, and agree to use the platform lawfully and responsibly. These terms should be reviewed by qualified legal counsel for the applicable jurisdiction.",
  },
];

export default function TermsCenter() {
  const [visible, setVisible] = useState(false);

  return (
    <>
      <Pressable onPress={() => setVisible(true)} style={styles.row}>
        <MaterialCommunityIcons color={theme.colors.primary} name="file-document-outline" size={21} />
        <Text style={styles.label}>Terms and conditions</Text>
        <MaterialCommunityIcons color={theme.colors.muted} name="chevron-right" size={20} />
      </Pressable>
      <Modal animationType="slide" onRequestClose={() => setVisible(false)} visible={visible}>
        <View style={styles.modal}>
          <View style={styles.header}>
            <Text style={styles.title}>RideGo Terms and Conditions</Text>
            <Pressable onPress={() => setVisible(false)}>
              <MaterialCommunityIcons color={theme.colors.text} name="close" size={25} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.content}>
            <Text style={styles.updated}>Effective date: November 2, 2026</Text>
            <Text style={styles.notice}>
              Please read these terms carefully before booking, offering, or joining a ride.
            </Text>
            {termsSections.map((section) => (
              <View key={section.title} style={styles.section}>
                <Text style={styles.sectionTitle}>{section.title}</Text>
                <Text style={styles.body}>{section.body}</Text>
              </View>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  modal: { backgroundColor: theme.colors.background, flex: 1, paddingTop: 50 },
  header: { alignItems: "center", borderBottomColor: theme.colors.border, borderBottomWidth: 1, flexDirection: "row", justifyContent: "space-between", padding: 18 },
  title: { color: theme.colors.text, flex: 1, fontSize: 20, fontWeight: "700", marginRight: 12 },
  content: { padding: 20, paddingBottom: 40 },
  updated: { color: theme.colors.muted, fontSize: 12, marginBottom: 14 },
  notice: { backgroundColor: theme.colors.primarySoft, borderRadius: 8, color: theme.colors.text, lineHeight: 20, marginBottom: 18, padding: 12 },
  section: { marginBottom: 18 },
  sectionTitle: { color: theme.colors.text, fontSize: 16, fontWeight: "700", marginBottom: 6 },
  body: { color: theme.colors.muted, fontSize: 14, lineHeight: 21 },
  row: { alignItems: "center", borderBottomColor: theme.colors.border, borderBottomWidth: 1, flexDirection: "row", minHeight: 52, paddingVertical: 8 },
  label: { color: theme.colors.text, flex: 1, fontSize: 14, marginLeft: 12 },
});
