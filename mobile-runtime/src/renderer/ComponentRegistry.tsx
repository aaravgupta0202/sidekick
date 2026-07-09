import React from 'react';
import { View, Text, StyleSheet, Image, TextInput, TouchableOpacity, Switch, Pressable } from 'react-native';

// Extend this registry as new components are needed
export const ComponentRegistry: Record<string, React.ComponentType<any>> = {
    'View': View,
    'Text': Text,
    'Image': Image,
    'TextInput': TextInput,
    'TouchableOpacity': TouchableOpacity,
    'Switch': Switch,
    
    // Override default Button with a premium Sidekick button
    'Button': ({ title, onPress, style, disabled, ...props }: any) => {
        const customColor = style?.color;
        const buttonStyle = { ...style };
        if (customColor) delete buttonStyle.color;
        
        return (
            <TouchableOpacity 
                style={[styles.button, disabled && styles.buttonDisabled, buttonStyle]} 
                onPress={onPress}
                activeOpacity={0.7}
                {...props}
            >
                <Text style={[styles.buttonText, customColor ? { color: customColor } : {}]}>{title}</Text>
            </TouchableOpacity>
        );
    },

    // Custom styled components for Sidekick
    'SidekickCard': ({ children, style, ...props }: any) => (
        <View style={[styles.card, style]} {...props}>
            {children}
        </View>
    ),
    
    'SidekickTitle': ({ title, style, ...props }: any) => (
        <Text style={[styles.title, style]} {...props}>{title}</Text>
    ),
    
    'SidekickLabel': ({ text, style, ...props }: any) => (
        <Text style={[styles.label, style]} {...props}>{text}</Text>
    ),
    
    'SidekickHeader': ({ title, subtitle, style, ...props }: any) => (
        <View style={[styles.header, style]} {...props}>
            <Text style={styles.headerTitle}>{title}</Text>
            {subtitle && <Text style={styles.headerSubtitle}>{subtitle}</Text>}
        </View>
    ),
    
    'SidekickGrid': ({ children, columns = 3, style, ...props }: any) => (
        <View style={[styles.grid, style]} {...props}>
            {React.Children.map(children, (child) => (
                <View style={{ width: `${100 / columns}%`, padding: 6 }}>
                    {child}
                </View>
            ))}
        </View>
    ),
    
    'SidekickProgressBar': ({ progress = 0, style, ...props }: any) => (
        <View style={[styles.progressBarContainer, style]} {...props}>
            <View style={[styles.progressBarFill, { width: `${Math.max(0, Math.min(100, progress))}%` }]} />
        </View>
    )
};

const styles = StyleSheet.create({
    card: {
        backgroundColor: 'rgba(30, 41, 59, 0.6)',
        padding: 24,
        borderRadius: 24,
        marginVertical: 12,
        width: '100%',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.05)',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.3,
        shadowRadius: 20,
        elevation: 10,
    },
    button: {
        backgroundColor: '#e0263d',
        paddingVertical: 14,
        paddingHorizontal: 20,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#e0263d',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 5,
    },
    buttonDisabled: {
        backgroundColor: '#45475a',
        shadowOpacity: 0,
    },
    buttonText: {
        color: '#ffffff',
        fontSize: 16,
        fontWeight: '700',
        letterSpacing: 0.5,
    },
    title: {
        fontSize: 28,
        fontWeight: '800',
        color: '#ffffff',
        marginBottom: 15,
        letterSpacing: -0.5,
    },
    header: {
        width: '100%',
        paddingBottom: 16,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(255, 255, 255, 0.08)',
        alignItems: 'center',
        marginBottom: 20,
    },
    headerTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: '#ffffff',
        letterSpacing: -0.2,
    },
    headerSubtitle: {
        fontSize: 14,
        color: '#94a3b8',
        marginTop: 4,
        fontWeight: '500',
    },
    label: {
        fontSize: 16,
        color: '#94a3b8',
        fontWeight: '500',
        marginVertical: 4,
        textAlign: 'center',
    },
    grid: {
        width: '100%',
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        marginTop: 10,
    },
    progressBarContainer: {
        height: 12,
        width: '100%',
        backgroundColor: 'rgba(0,0,0,0.2)',
        borderRadius: 10,
        overflow: 'hidden',
        marginVertical: 20,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.05)',
    },
    progressBarFill: {
        height: '100%',
        backgroundColor: '#e0263d',
        borderRadius: 10,
        shadowColor: '#e0263d',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.8,
        shadowRadius: 10,
    }
});
