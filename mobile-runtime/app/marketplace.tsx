import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ActivityIndicator, Image } from 'react-native';
import { WebView } from 'react-native-webview';

export default function MarketplaceScreen() {
  const [url, setUrl] = useState('');
  const [activeUrl, setActiveUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const open = () => {
    const trimmed = url.trim();
    if (!trimmed) return;
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    setFailed(false);
    setLoading(true);
    setActiveUrl(withScheme);
  };

  const changeUrl = () => {
    setActiveUrl(null);
    setFailed(false);
  };

  if (!activeUrl) {
    return (
      <View style={styles.container}>
        <View style={styles.glowBlob} />
        <View style={styles.card}>
          <Image source={require('../assets/images/icon.png')} style={styles.brandMark} />
          <Text style={styles.title}>Marketplace</Text>
          <Text style={styles.subtitle}>Enter the URL of a Sidekick Marketplace to browse Companions.</Text>
          <TextInput
            style={styles.input}
            value={url}
            onChangeText={setUrl}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            placeholder="your-marketplace.netlify.app"
            placeholderTextColor="#64748b"
            onSubmitEditing={open}
          />
          <TouchableOpacity style={[styles.openBtn, !url.trim() && styles.openBtnDisabled]} onPress={open} disabled={!url.trim()}>
            <Text style={styles.openBtnText}>Open</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        <TouchableOpacity onPress={changeUrl}>
          <Text style={styles.toolbarLink}>Change URL</Text>
        </TouchableOpacity>
        <Text style={styles.toolbarUrl} numberOfLines={1}>{activeUrl}</Text>
      </View>

      {failed ? (
        <View style={styles.errorContainer}>
          <Text style={styles.errorTitle}>Couldn't load that page</Text>
          <Text style={styles.errorSubtitle}>Check the URL and that you're connected to the internet.</Text>
          <TouchableOpacity style={styles.openBtn} onPress={open}>
            <Text style={styles.openBtnText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <WebView
          source={{ uri: activeUrl }}
          style={styles.webview}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          onLoadStart={() => setLoading(true)}
          onLoadEnd={() => setLoading(false)}
          onError={() => { setLoading(false); setFailed(true); }}
          onHttpError={() => { setLoading(false); setFailed(true); }}
        />
      )}

      {loading && !failed && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color="#e0263d" />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B0F19',
  },
  glowBlob: {
    position: 'absolute',
    width: 300,
    height: 300,
    borderRadius: 150,
    top: -100,
    left: -50,
    backgroundColor: '#e0263d',
    opacity: 0.12,
  },
  card: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  brandMark: {
    width: 48,
    height: 48,
    borderRadius: 13,
    marginBottom: 18,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: '#ffffff',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: '#94a3b8',
    textAlign: 'center',
    marginBottom: 28,
    lineHeight: 20,
  },
  input: {
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    color: '#f8fafc',
    width: '100%',
    padding: 16,
    borderRadius: 14,
    fontSize: 15,
    textAlign: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    marginBottom: 16,
  },
  openBtn: {
    backgroundColor: '#e0263d',
    width: '100%',
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
  },
  openBtnDisabled: {
    opacity: 0.4,
  },
  openBtnText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.9)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  toolbarLink: {
    color: '#e0263d',
    fontSize: 13,
    fontWeight: '700',
  },
  toolbarUrl: {
    flex: 1,
    color: '#64748b',
    fontSize: 12,
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  loadingOverlay: {
    position: 'absolute',
    top: 44,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0B0F19',
  },
  errorContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#ffffff',
    marginBottom: 8,
  },
  errorSubtitle: {
    fontSize: 14,
    color: '#94a3b8',
    textAlign: 'center',
    marginBottom: 24,
  },
});
