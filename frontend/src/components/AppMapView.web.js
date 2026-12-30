import { StyleSheet, View } from "react-native";

export function Marker() {
  return null;
}

export default function MapView({ children, initialRegion, region, style }) {
  const activeRegion = region || initialRegion || {
    latitude: 20.5937,
    longitude: 78.9629,
    latitudeDelta: 12,
    longitudeDelta: 12,
  };
  const lat = Number(activeRegion.latitude) || 20.5937;
  const lon = Number(activeRegion.longitude) || 78.9629;
  const latDelta = Number(activeRegion.latitudeDelta) || 12;
  const lonDelta = Number(activeRegion.longitudeDelta) || 12;
  const minLon = (lon - lonDelta / 2).toFixed(4);
  const minLat = (lat - latDelta / 2).toFixed(4);
  const maxLon = (lon + lonDelta / 2).toFixed(4);
  const maxLat = (lat + latDelta / 2).toFixed(4);
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${minLon}%2C${minLat}%2C${maxLon}%2C${maxLat}&layer=mapnik&marker=${lat}%2C${lon}`;

  return (
    <View style={[styles.container, style]}>
      <iframe
        src={src}
        style={{ border: 0, height: "100%", width: "100%" }}
        title="RideGo map preview"
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: "#e6f0f8",
    overflow: "hidden",
  },
});
