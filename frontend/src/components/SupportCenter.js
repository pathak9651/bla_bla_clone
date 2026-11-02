import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { io } from "socket.io-client";
import { SOCKET_URL } from "../constants/config";
import { theme } from "../constants/theme";
import { fetchSupportConversations, fetchSupportMessages, sendSupportMessage } from "../services/api";

export default function SupportCenter({ token, userId, isAdmin = false, openSignal = false, onClose }) {
  const [visible, setVisible] = useState(false);
  const [conversations, setConversations] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const socketRef = useRef(null);

  useEffect(() => {
    const socket = io(SOCKET_URL, { auth: { token }, autoConnect: false });
    socketRef.current = socket;
    socket.on("new_support_message", (message) => {
      if (selected?.id === message.conversation_id) {
        setMessages((current) => current.some((item) => item.id === message.id) ? current : [...current, message]);
      }
      setConversations((current) => current.map((item) => item.id === message.conversation_id
        ? { ...item, last_message: message.message, last_message_at: message.created_at }
        : item));
    });
    return () => socket.disconnect();
  }, [token, selected?.id]);

  useEffect(() => {
    if (openSignal) openInbox();
  }, [openSignal]);

  async function loadConversations() {
    try { setConversations(await fetchSupportConversations(token)); } catch (requestError) { setError(requestError.message); }
  }

  async function openConversation(conversation) {
    setSelected(conversation);
    try {
      setMessages(await fetchSupportMessages(token, conversation.id));
      const socket = socketRef.current;
      if (socket) {
        if (!socket.connected) socket.connect();
        socket.emit("join_support", conversation.id, (result) => { if (result && !result.ok) setError(result.error); });
      }
    } catch (requestError) { setError(requestError.message); }
  }

  function openInbox() { setVisible(true); loadConversations(); }
  function closeInbox() { setSelected(null); setMessages([]); setVisible(false); onClose?.(); }

  async function submit() {
    const message = text.trim();
    if (!message || !selected) return;
    setText("");
    const socket = socketRef.current;
    if (socket?.connected) {
      socket.emit("send_support_message", { conversationId: selected.id, message }, (result) => {
        if (result && !result.ok) setError(result.error);
      });
    } else {
      try {
        const created = await sendSupportMessage(token, selected.id, message);
        setMessages((current) => [...current, created]);
      } catch (requestError) {
        setError(requestError.message);
      }
    }
  }

  return (
    <>
      <Modal animationType="slide" onRequestClose={closeInbox} visible={visible}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.modal}>
          <View style={styles.header}>
            {selected ? <Pressable onPress={() => setSelected(null)}><MaterialCommunityIcons color={theme.colors.text} name="arrow-left" size={24} /></Pressable> : null}
            <Text style={styles.title}>{selected ? (isAdmin ? selected.requester_name : "RideGo Support") : "Help and support"}</Text>
            <Pressable onPress={closeInbox} style={styles.close}><MaterialCommunityIcons color={theme.colors.text} name="close" size={24} /></Pressable>
          </View>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {selected ? (
            <>
              <FlatList contentContainerStyle={styles.messages} data={messages} keyExtractor={(item) => String(item.id)} renderItem={({ item }) => {
                const mine = Number(item.sender_id) === Number(userId);
                return <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}><Text style={mine ? styles.mineText : styles.theirText}>{item.message}</Text></View>;
              }} />
              <View style={styles.composer}><TextInput onChangeText={setText} onSubmitEditing={submit} placeholder="Type your query..." style={styles.input} value={text} /><Pressable disabled={!text.trim()} onPress={submit} style={styles.send}><MaterialCommunityIcons color={theme.colors.white} name="send" size={19} /></Pressable></View>
            </>
          ) : (
            <FlatList contentContainerStyle={styles.list} data={conversations} keyExtractor={(item) => String(item.id)} ListEmptyComponent={<Text style={styles.empty}>{isAdmin ? "No support queries yet." : "Contact RideGo support for help."}</Text>} renderItem={({ item }) => (
              <Pressable onPress={() => openConversation(item)} style={styles.row}><MaterialCommunityIcons color={theme.colors.primary} name="help-circle-outline" size={28} /><View style={styles.copy}><Text style={styles.name}>{isAdmin ? item.requester_name : "RideGo Support"}</Text><Text numberOfLines={1} style={styles.preview}>{item.last_message || "Start a support conversation"}</Text></View><MaterialCommunityIcons color={theme.colors.muted} name="chevron-right" size={22} /></Pressable>
            )} />
          )}
        </KeyboardAvoidingView>
      </Modal>
      {openSignal ? null : <Pressable accessibilityLabel="Open help and support" onPress={openInbox} style={styles.trigger}><MaterialCommunityIcons color={theme.colors.primary} name="help-circle-outline" size={21} /><Text style={styles.triggerText}>Help and support</Text></Pressable>}
    </>
  );
}

const styles = StyleSheet.create({
  modal: { backgroundColor: theme.colors.background, flex: 1, paddingTop: Platform.OS === "ios" ? 48 : 25 },
  header: { alignItems: "center", borderBottomColor: theme.colors.border, borderBottomWidth: 1, flexDirection: "row", minHeight: 58, paddingHorizontal: 16 },
  title: { color: theme.colors.text, fontSize: 19, fontWeight: "700", marginLeft: 12 }, close: { marginLeft: "auto" },
  error: { color: theme.colors.error, padding: 8, textAlign: "center" }, list: { padding: 16 },
  row: { alignItems: "center", borderBottomColor: theme.colors.border, borderBottomWidth: 1, flexDirection: "row", paddingVertical: 15 },
  copy: { flex: 1, marginLeft: 12 }, name: { color: theme.colors.text, fontSize: 16, fontWeight: "700" }, preview: { color: theme.colors.muted, marginTop: 4 },
  empty: { color: theme.colors.muted, padding: 24, textAlign: "center" }, messages: { padding: 16 },
  bubble: { borderRadius: 16, marginBottom: 10, maxWidth: "82%", padding: 11 }, mine: { alignSelf: "flex-end", backgroundColor: theme.colors.primary }, theirs: { alignSelf: "flex-start", backgroundColor: theme.colors.surface },
  mineText: { color: theme.colors.white }, theirText: { color: theme.colors.text }, composer: { alignItems: "center", borderTopColor: theme.colors.border, borderTopWidth: 1, flexDirection: "row", padding: 8 },
  input: { backgroundColor: theme.colors.input, borderRadius: 20, flex: 1, paddingHorizontal: 15, paddingVertical: 10 }, send: { alignItems: "center", backgroundColor: theme.colors.primary, borderRadius: 22, height: 44, justifyContent: "center", marginLeft: 8, width: 44 },
  trigger: { alignItems: "center", flexDirection: "row", paddingVertical: 12 }, triggerText: { color: theme.colors.text, marginLeft: 10 },
});
