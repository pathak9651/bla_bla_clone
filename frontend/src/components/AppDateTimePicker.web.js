import { StyleSheet, View } from "react-native";

export default function DateTimePicker({ minimumDate, onChange, value }) {
  const formatDate = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const currentValue = value instanceof Date ? formatDate(value) : "";
  const minValue = minimumDate instanceof Date ? formatDate(minimumDate) : undefined;

  return (
    <View style={styles.container}>
      <input
        min={minValue}
        onChange={(event) => {
          const picked = event.target.value;
          if (!picked || !onChange) {
            return;
          }
          const [year, month, day] = picked.split("-").map(Number);
          const next = new Date(year, month - 1, day);
          onChange({ type: "set" }, next);
        }}
        style={{
          border: "1px solid #d0d5dd",
          borderRadius: 8,
          fontSize: 14,
          padding: 8,
          width: "100%",
        }}
        type="date"
        value={currentValue}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginVertical: 6,
    width: "100%",
  },
});
