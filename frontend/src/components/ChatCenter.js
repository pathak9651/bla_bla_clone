import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { io } from "socket.io-client";
import { SOCKET_URL } from "../constants/config";
import { theme } from "../constants/theme";
import {
  fetchChatConversations,
  fetchChatMessages,
  sendChatMessage,
} from "../services/api";

export default function ChatCenter({ token, userId, openSignal = false, onClose, showTrigger = true }) {
  const [visible, setVisible] = useState(false);
  const [conversations, setConversations] = useState([]);
  const [selectedConversation, setSelectedConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messageText, setMessageText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const socketRef = useRef(null);

  useEffect(() => {
    const socket = io(SOCKET_URL, { auth: { token }, autoConnect: false });
    socketRef.current = socket;
    socket.on("new_message", (message) => {
      setMessages((current) => (
        current.some((item) => item.id === message.id) ? current : [...current, message]
      ));
      setConversations((current) => current.map((conversation) => (
        conversation.id === message.conversation_id
          ? { ...conversation, last_message: message.message, last_message_at: message.created_at }
          : conversation
      )));
    });
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token]);

  useEffect(() => {
    if (openSignal) {
      openInbox();
    }
  }, [openSignal]);

  async function loadConversations() {
    setLoading(true);
    setError("");
    try {
      setConversations(await fetchChatConversations(token));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function openConversation(conversation) {
    setSelectedConversation(conversation);
    setLoading(true);
    setError("");
    try {
      const loadedMessages = await fetchChatMessages(token, conversation.id);
      setMessages(loadedMessages);
      const socket = socketRef.current;
      if (socket) {
        if (!socket.connected) socket.connect();
        socket.emit("join_conversation", conversation.id, (result) => {
          if (result && !result.ok) setError(result.error);
        });
      }
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  function closeConversation() {
    if (selectedConversation && socketRef.current) {
      socketRef.current.emit("leave_conversation", selectedConversation.id);
    }
    setSelectedConversation(null);
    setMessages([]);
    setMessageText("");
  }

  async function submitMessage() {
    const message = messageText.trim();
    if (!message || !selectedConversation) return;
    setMessageText("");
    const socket = socketRef.current;
    if (socket?.connected) {
      socket.emit("send_message", {
        conversationId: selectedConversation.id,
        message,
      }, (result) => {
        if (result && !result.ok) setError(result.error);
      });
      return;
    }
    try {
      const created = await sendChatMessage(token, selectedConversation.id, message);
      setMessages((current) => [...current, created]);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  function openInbox() {
    setVisible(true);
    loadConversations();
  }

  function closeInbox() {
    closeConversation();
    setVisible(false);
    onClose?.();
  }

  const otherParticipant = (conversation) => (
    Number(conversation.passenger_id) === Number(userId)
      ? conversation.driver_name
      : conversation.passenger_name
  );

  return (
    <>
      {showTrigger ? (
      <Pressable accessibilityLabel="Open inbox" onPress={openInbox} style={styles.iconButton}>
        <MaterialCommunityIcons color={theme.colors.primary} name="inbox-outline" size={27} />
      </Pressable>
      ) : null}
      <Modal animationType="slide" onRequestClose={closeInbox} visible={visible}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.modal}
        >
          <View style={styles.header}>
            {selectedConversation ? (
              <Pressable onPress={closeConversation} style={styles.backButton}>
                <MaterialCommunityIcons color={theme.colors.text} name="arrow-left" size={24} />
              </Pressable>
            ) : null}
            <Text style={styles.title}>
              {selectedConversation ? otherParticipant(selectedConversation) : "Inbox"}
            </Text>
            <Pressable onPress={closeInbox} style={styles.closeButton}>
              <MaterialCommunityIcons color={theme.colors.text} name="close" size={25} />
            </Pressable>
          </View>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {selectedConversation ? (
            <>
              <FlatList
                contentContainerStyle={styles.messageList}
                data={messages}
                keyExtractor={(item) => String(item.id)}
                renderItem={({ item }) => {
                  const mine = Number(item.sender_id) === Number(userId);
                  return (
                    <View style={[styles.messageBubble, mine ? styles.myMessage : styles.theirMessage]}>
                      <Text style={mine ? styles.myMessageText : styles.theirMessageText}>{item.message}</Text>
                      <Text style={styles.messageTime}>{new Date(item.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</Text>
                    </View>
                  );
                }}
              />
              <View style={styles.composer}>
                <TextInput
                  maxLength={2000}
                  onChangeText={setMessageText}
                  onSubmitEditing={submitMessage}
                  placeholder="Type a message..."
                  style={styles.input}
                  value={messageText}
                />
                <Pressable disabled={!messageText.trim()} onPress={submitMessage} style={styles.sendButton}>
                  <MaterialCommunityIcons color={theme.colors.white} name="send" size={20} />
                </Pressable>
              </View>
            </>
          ) : (
            <FlatList
              contentContainerStyle={styles.conversationList}
              data={conversations}
              keyExtractor={(item) => String(item.id)}
              ListEmptyComponent={!loading ? <Text style={styles.empty}>Book a ride to start chatting with the driver.</Text> : null}
              renderItem={({ item }) => (
                <Pressable onPress={() => openConversation(item)} style={styles.conversation}>
                  <View style={styles.avatar}>
                    <MaterialCommunityIcons color={theme.colors.primary} name="account" size={24} />
                  </View>
                  <View style={styles.conversationText}>
                    <Text style={styles.participant}>{otherParticipant(item)}</Text>
                    <Text numberOfLines={1} style={styles.route}>{item.origin} to {item.destination}</Text>
                    <Text numberOfLines={1} style={styles.preview}>{item.last_message || "Start the conversation"}</Text>
                  </View>
                  <MaterialCommunityIcons color={theme.colors.muted} name="chevron-right" size={22} />
                </Pressable>
              )}
            />
          )}
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  modal: { backgroundColor: theme.colors.background, flex: 1, paddingTop: Platform.OS === "ios" ? 48 : 25 },
  header: { alignItems: "center", borderBottomColor: theme.colors.border, borderBottomWidth: 1, flexDirection: "row", minHeight: 58, paddingHorizontal: theme.spacing.medium },
  backButton: { marginRight: theme.spacing.small },
  closeButton: { marginLeft: "auto" },
  title: { color: theme.colors.text, fontSize: 20, fontWeight: "700" },
  error: { color: theme.colors.error, padding: theme.spacing.small, textAlign: "center" },
  conversationList: { padding: theme.spacing.medium },
  conversation: { alignItems: "center", borderBottomColor: theme.colors.border, borderBottomWidth: 1, flexDirection: "row", paddingVertical: 14 },
  avatar: { alignItems: "center", backgroundColor: theme.colors.primarySoft, borderRadius: 24, height: 48, justifyContent: "center", width: 48 },
  conversationText: { flex: 1, marginLeft: theme.spacing.medium },
  participant: { color: theme.colors.text, fontSize: 16, fontWeight: "700" },
  route: { color: theme.colors.muted, fontSize: 12, marginTop: 3 },
  preview: { color: theme.colors.text, marginTop: 6 },
  empty: { color: theme.colors.muted, padding: theme.spacing.large, textAlign: "center" },
  messageList: { padding: theme.spacing.medium },
  messageBubble: { borderRadius: 16, marginBottom: 10, maxWidth: "82%", padding: 11 },
  myMessage: { alignSelf: "flex-end", backgroundColor: theme.colors.primary },
  theirMessage: { alignSelf: "flex-start", backgroundColor: theme.colors.surface },
  myMessageText: { color: theme.colors.white, fontSize: 15 },
  theirMessageText: { color: theme.colors.text, fontSize: 15 },
  messageTime: { color: theme.colors.muted, fontSize: 10, marginTop: 5, textAlign: "right" },
  composer: { alignItems: "center", borderTopColor: theme.colors.border, borderTopWidth: 1, flexDirection: "row", padding: theme.spacing.small },
  input: { backgroundColor: theme.colors.input, borderRadius: 20, color: theme.colors.text, flex: 1, maxHeight: 100, paddingHorizontal: 15, paddingVertical: 10 },
  sendButton: { alignItems: "center", backgroundColor: theme.colors.primary, borderRadius: 22, height: 44, justifyContent: "center", marginLeft: 8, width: 44 },
  iconButton: { padding: 3 },
});
