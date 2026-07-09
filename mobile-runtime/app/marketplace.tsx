import React from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

export default function MarketplaceScreen() {
  return (
    <View style={styles.container}>
      <WebView 
        source={{ uri: 'http://192.168.1.10:3000' }} 
        style={styles.webview}
        javaScriptEnabled={true}
        domStorageEnabled={true}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#09090b', // Matches marketplace dark theme
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  }
});
