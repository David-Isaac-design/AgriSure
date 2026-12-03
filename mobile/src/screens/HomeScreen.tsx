import { View, Text, StyleSheet, ScrollView } from 'react-native';

export default function HomeScreen() {
  return (
    <ScrollView contentContainerStyle={styles.container} accessible={false}>
      <View style={styles.header} accessible accessibilityRole="header">
        <Text style={styles.title} accessibilityRole="header">Amana Mobile</Text>
        <Text style={styles.subtitle}>Trust as a Service for Agricultural Products</Text>
      </View>

      <View style={styles.content}>
        <Text style={styles.sectionTitle} accessibilityRole="header">Getting Started</Text>
        <Text style={styles.text}>
          This is your Amana mobile application. Connect your Stellar wallet to begin trading securely.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    padding: 20,
  },
  header: {
    marginBottom: 40,
    marginTop: 40,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
  },
  content: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 20,
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
  },
  text: {
    fontSize: 14,
    color: '#555',
    lineHeight: 22,
  },
});
